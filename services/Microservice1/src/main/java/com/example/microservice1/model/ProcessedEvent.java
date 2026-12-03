package com.example.microservice1.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** A Kafka event this service has already applied. Inserted in the same transaction as the effect. */
@Entity
@Table(name = "processed_events")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ProcessedEvent {

    @Id
    @Column(length = 150)
    private String eventId;

    @Column(nullable = false, length = 100)
    private String topic;

    @Column(nullable = false)
    private LocalDateTime processedAt;
}
