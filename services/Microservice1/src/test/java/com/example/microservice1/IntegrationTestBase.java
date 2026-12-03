package com.example.microservice1;

import com.example.microservice1.Dto.InventoryRequest;
import com.example.microservice1.Dto.InventoryResponse;
import com.example.microservice1.Event.EventPublisher;
import com.example.microservice1.Service.InventoryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.redpanda.RedpandaContainer;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Boots the real service against real Postgres (schema from the Flyway migrations, validated by
 * Hibernate), Redis and Kafka (Redpanda). Containers start once and are shared by all test classes.
 * Each test uses its own random tenant, so tests do not need cleanup and cannot see each other's data.
 */
@SpringBootTest(properties = {
        "agent.reorder.enabled=false",
        "tenant.service.url=http://localhost:1",
        "spring.kafka.consumer.auto-offset-reset=earliest"
})
public abstract class IntegrationTestBase {

    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);
    static final RedpandaContainer KAFKA = new RedpandaContainer("docker.redpanda.com/redpandadata/redpanda:v23.2.19");

    static {
        POSTGRES.start();
        REDIS.start();
        KAFKA.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        registry.add("spring.kafka.bootstrap-servers", KAFKA::getBootstrapServers);
    }

    @Autowired
    protected InventoryService inventoryService;

    /** Spy (in the shared context) to assert which events were published. */
    @SpyBean
    protected EventPublisher events;

    protected static String newTenant() {
        return "t-" + UUID.randomUUID().toString().substring(0, 8);
    }

    protected InventoryResponse createItem(String tenantId, String sku, int quantity, int reorderLevel) {
        InventoryRequest r = new InventoryRequest();
        r.setSku(sku);
        r.setProductName("Product " + sku);
        r.setDescription("test item");
        r.setQuantity(quantity);
        r.setReorderLevel(reorderLevel);
        r.setMaxStockLevel(1000);
        r.setUnitPrice(new BigDecimal("12.50"));
        r.setWarehouseId("1");
        return inventoryService.createInventory(r, tenantId);
    }
}
