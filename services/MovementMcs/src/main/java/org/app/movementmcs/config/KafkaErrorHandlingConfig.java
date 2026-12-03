package org.app.movementmcs.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.ByteArraySerializer;
import org.apache.kafka.common.serialization.Serializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.kafka.support.serializer.DelegatingByTypeSerializer;
import org.springframework.kafka.support.serializer.JsonSerializer;
import org.springframework.util.backoff.FixedBackOff;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Kafka consumer error handling.
 *
 * A listener that throws is retried {@value #RETRIES} times, {@value #BACKOFF_MS} ms apart. If it still
 * fails, the record is published to "&lt;topic&gt;.DLT" (the exception and original topic/offset are in
 * the headers) and the consumer moves on. Records that cannot be deserialized go to the DLT at once.
 * Before this, a failing record was either dropped silently or retried forever.
 *
 * Inspect a dead-letter topic:  docker compose exec kafka rpk topic consume stock-moved.DLT
 */
@Configuration
public class KafkaErrorHandlingConfig {

    static final long RETRIES = 3;
    static final long BACKOFF_MS = 1000;

    /** Topics this service consumes; a ".DLT" topic is created for each. */
    static final List<String> CONSUMED_TOPICS = List.of(
            "inventory-reserved",
            "inventory-released",
            "warehouse-assigned",
            "order-status-changed",
            "stock-received",
            "movement-tracking",
            "agent-commands");

    @Bean
    public DefaultErrorHandler kafkaErrorHandler(
            @Value("${spring.kafka.bootstrap-servers:localhost:9092}") String bootstrapServers) {
        Map<String, Object> props = new HashMap<>();
        props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);

        // The failed value may be raw bytes (deserialization failure), a String or a JSON object.
        Map<Class<?>, Serializer<?>> valueSerializers = new LinkedHashMap<>();
        valueSerializers.put(byte[].class, new ByteArraySerializer());
        valueSerializers.put(String.class, new StringSerializer());
        valueSerializers.put(Object.class, new JsonSerializer<>());

        @SuppressWarnings({"unchecked", "rawtypes"})
        DefaultKafkaProducerFactory<Object, Object> producerFactory = new DefaultKafkaProducerFactory<>(props,
                (Serializer) new StringSerializer(), (Serializer) new DelegatingByTypeSerializer(valueSerializers, true));
        KafkaTemplate<Object, Object> dltTemplate = new KafkaTemplate<>(producerFactory);

        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(dltTemplate,
                (record, ex) -> new TopicPartition(record.topic() + ".DLT", -1));

        DefaultErrorHandler handler = new DefaultErrorHandler(recoverer, new FixedBackOff(BACKOFF_MS, RETRIES));
        // Retrying these cannot succeed: the message itself is wrong.
        handler.addNotRetryableExceptions(IllegalArgumentException.class, ClassCastException.class,
                NullPointerException.class);
        return handler;
    }

    @Bean
    public KafkaAdmin.NewTopics deadLetterTopics() {
        return new KafkaAdmin.NewTopics(CONSUMED_TOPICS.stream()
                .map(topic -> TopicBuilder.name(topic + ".DLT").partitions(1).replicas(1).build())
                .toArray(NewTopic[]::new));
    }

    /** Produced here (shipments), consumed by inventory, billing, warehouse and alert. */
    @Bean
    public NewTopic stockMovedTopic() {
        return TopicBuilder.name("stock-moved").partitions(3).replicas(1).build();
    }

    /**
     * Declares the shared topics this service consumes with the same partition count the producers use
     * (3), so whichever service starts first creates them at full size. If a consumer subscribed first,
     * the broker would auto-create a 1-partition topic; the producer would later grow it and events on
     * the new partitions would wait for a metadata refresh (up to 5 minutes).
     */
    @Bean
    public KafkaAdmin.NewTopics sharedTopics(List<NewTopic> alreadyDeclared) {
        java.util.Set<String> declared = alreadyDeclared.stream().map(NewTopic::name)
                .collect(java.util.stream.Collectors.toSet());
        return new KafkaAdmin.NewTopics(CONSUMED_TOPICS.stream()
                .filter(topic -> !topic.startsWith("agent-"))   // agent topics are owned by the alert service
                .filter(topic -> !declared.contains(topic))      // this service already declares it
                .map(topic -> TopicBuilder.name(topic).partitions(3).replicas(1).build())
                .toArray(NewTopic[]::new));
    }
}
