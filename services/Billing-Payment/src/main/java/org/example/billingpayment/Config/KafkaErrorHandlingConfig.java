package org.example.billingpayment.Config;

import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.TopicPartition;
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
import org.springframework.util.backoff.FixedBackOff;

import java.util.List;
import java.util.Map;

/**
 * A listener that throws is retried {@value #RETRIES} times, {@value #BACKOFF_MS} ms apart; then the record
 * goes to "&lt;topic&gt;.DLT" (with the exception in its headers) and the consumer moves on.
 * Inspect one with:  docker compose exec kafka rpk topic consume order-created.DLT
 */
@Configuration
public class KafkaErrorHandlingConfig {

    static final long RETRIES = 3;
    static final long BACKOFF_MS = 1000;
    static final List<String> CONSUMED_TOPICS = List.of("order-created", "order-cancelled", "stock-moved", "payment.webhook.stripe");

    @Bean
    public DefaultErrorHandler kafkaErrorHandler(
            @Value("${spring.kafka.bootstrap-servers:localhost:9092}") String bootstrapServers) {
        KafkaTemplate<String, String> dltTemplate = new KafkaTemplate<>(new DefaultKafkaProducerFactory<>(
                Map.of(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers),
                new StringSerializer(), new StringSerializer()));
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(dltTemplate,
                (record, ex) -> new TopicPartition(record.topic() + ".DLT", -1));
        DefaultErrorHandler handler = new DefaultErrorHandler(recoverer, new FixedBackOff(BACKOFF_MS, RETRIES));
        // The message itself is wrong; retrying cannot help.
        handler.addNotRetryableExceptions(IllegalArgumentException.class, NullPointerException.class,
                com.fasterxml.jackson.core.JsonProcessingException.class);
        return handler;
    }

    @Bean
    public KafkaAdmin.NewTopics billingDeadLetterTopics() {
        return new KafkaAdmin.NewTopics(CONSUMED_TOPICS.stream()
                .map(topic -> TopicBuilder.name(topic + ".DLT").partitions(1).replicas(1).build())
                .toArray(NewTopic[]::new));
    }
}
