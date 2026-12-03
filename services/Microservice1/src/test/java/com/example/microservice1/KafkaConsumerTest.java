package com.example.microservice1;

import com.example.microservice1.Dto.InventoryResponse;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.serialization.StringSerializer;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * Sends events the way other services do (plain JSON, no "__TypeId__" header, or a header naming
 * a class that only exists in the sender) and checks this service applies them.
 */
class KafkaConsumerTest extends IntegrationTestBase {

    private void send(String topic, String key, String json, String typeIdHeader) {
        try (KafkaProducer<String, String> producer = new KafkaProducer<>(Map.of(
                ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA.getBootstrapServers(),
                ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class,
                ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class))) {
            ProducerRecord<String, String> record = new ProducerRecord<>(topic, key, json);
            if (typeIdHeader != null) {
                record.headers().add("__TypeId__", typeIdHeader.getBytes());
            }
            producer.send(record);
            producer.flush();
        }
    }

    @Test
    void stockMovedFromMovementServiceDeductsShippedStockExactlyOnce() {
        String tenant = newTenant();
        createItem(tenant, "KAFKA-1", 10, 0);
        inventoryService.reserveStock("KAFKA-1", 3, tenant);
        String eventId = UUID.randomUUID().toString();
        String json = """
                {"eventId":"%s","tenantId":"%s","sku":"KAFKA-1","productId":1,"movementType":"OUT",
                 "quantity":3,"referenceNumber":"ORD-K1","timestamp":"2026-12-03T10:15:30"}
                """.formatted(eventId, tenant);

        send("stock-moved", "KAFKA-1", json, null);
        send("stock-moved", "KAFKA-1", json, null); // redelivery / duplicate

        await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> {
            InventoryResponse item = inventoryService.getAllInventoryForTenant(tenant).get(0);
            assertThat(item.getQuantity()).isEqualTo(7);
            assertThat(item.getReservedQuantity()).isZero();
        });
        // Give the duplicate time to be (not) applied, then check again.
        await().pollDelay(Duration.ofSeconds(3)).atMost(Duration.ofSeconds(10)).untilAsserted(() ->
                assertThat(inventoryService.getAllInventoryForTenant(tenant).get(0).getQuantity()).isEqualTo(7));
    }

    @Test
    void foreignTypeHeaderDoesNotBreakConsumption() {
        String tenant = newTenant();
        createItem(tenant, "KAFKA-2", 10, 0);
        inventoryService.reserveStock("KAFKA-2", 2, tenant);
        String json = """
                {"eventId":"%s","tenantId":"%s","sku":"KAFKA-2","movementType":"OUT","quantity":2}
                """.formatted(UUID.randomUUID(), tenant);

        send("stock-moved", "KAFKA-2", json, "org.app.movementmcs.Dto.StockUpdateEvent");

        await().atMost(Duration.ofSeconds(30)).untilAsserted(() ->
                assertThat(inventoryService.getAllInventoryForTenant(tenant).get(0).getQuantity()).isEqualTo(8));
    }

    @Test
    void poisonMessageDoesNotBlockLaterEvents() {
        String tenant = newTenant();
        createItem(tenant, "KAFKA-3", 10, 0);
        inventoryService.reserveStock("KAFKA-3", 1, tenant);

        send("stock-moved", "KAFKA-3", "this is not json", null);
        send("stock-moved", "KAFKA-3", """
                {"eventId":"%s","tenantId":"%s","sku":"KAFKA-3","movementType":"OUT","quantity":1}
                """.formatted(UUID.randomUUID(), tenant), null);

        await().atMost(Duration.ofSeconds(30)).untilAsserted(() ->
                assertThat(inventoryService.getAllInventoryForTenant(tenant).get(0).getQuantity()).isEqualTo(9));
    }
}
