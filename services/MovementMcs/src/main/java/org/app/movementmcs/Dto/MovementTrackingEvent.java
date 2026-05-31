package org.app.movementmcs.Dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MovementTrackingEvent {
    private Long movementId;
    private Double latitude;
    private Double longitude;
    private String status;
    private LocalDateTime timestamp;
}
