package org.app.movementmcs.Controller;
import jakarta.validation.Valid;
import lombok.AllArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.app.movementmcs.Dto.MovementRequest;
import org.app.movementmcs.Dto.MovementResponse;
import org.app.movementmcs.Dto.MovementTrackingEvent;
import org.app.movementmcs.Entity.MovementTracking;
import org.app.movementmcs.Repository.MovementTrackingRepository;
import org.app.movementmcs.Service.MovementService;
import org.app.movementmcs.Service.KafkaEventProducer;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.HashMap;

@RestController
@RequestMapping("/api/v1/movements")
@Slf4j
@AllArgsConstructor
public class MovementController {

    private final MovementService movementService;
    private final KafkaEventProducer kafkaEventProducer;
    private final MovementTrackingRepository trackingRepository;


    @PostMapping
    public ResponseEntity<MovementResponse>createMovement(@Valid @RequestBody MovementRequest request){
        log.info("Received Movement request: type={}, productId={},quantity{},",
                request.getMovementType(),request.getProductId(),request.getQuantity()
        );

        MovementResponse response = movementService.createMovement(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<MovementResponse>> getAllMovements() {
        log.info("Fetching all movements");
        return ResponseEntity.ok(movementService.getAllMovements());
    }

    @GetMapping("/product/{productId}")
    public ResponseEntity<List<MovementResponse>> getMovementsByProduct(
            @PathVariable Long productId
    ){
        log.info("Fetching movements for productId={}",productId);
        List<MovementResponse>movements = movementService.getMovementsByProduct(productId);
        return ResponseEntity.ok(movements);
    }

    @GetMapping("/warehouse/{warehouseId}")
    public ResponseEntity<List<MovementResponse>> getMovementsByWarehouse(@PathVariable Long warehouseId){
        log.info("Fetching movements for warehouseId={}",warehouseId);
        List<MovementResponse> movements = movementService.getMovementsByWarehouse(warehouseId);
        return ResponseEntity.ok(movements);
    }


    @GetMapping("/date-range")
    public ResponseEntity<List<MovementResponse>>getMovementsByDateRange(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate)
            {
                log.info("Fetching movements for date range: {} to {}",startDate,endDate);
                List<MovementResponse>movements =movementService.getMovementsByDateRange(startDate,endDate);
                return ResponseEntity.ok(movements);
    }

    @PostMapping("/{movementId}/tracking")
    public ResponseEntity<Map<String, String>> updateLocation(
            @PathVariable Long movementId,
            @RequestBody MovementTrackingEvent request) {
        log.info("Received tracking update request for movement {}: lat={}, lon={}, status={}",
                movementId, request.getLatitude(), request.getLongitude(), request.getStatus());
        
        request.setMovementId(movementId);
        if (request.getTimestamp() == null) {
            request.setTimestamp(LocalDateTime.now());
        }

        kafkaEventProducer.publishMovementTrackingEvent(request);
        
        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Location update published to Kafka");
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{movementId}/tracking")
    public ResponseEntity<List<MovementTracking>> getTrackingHistory(@PathVariable Long movementId) {
        log.info("Fetching tracking history for movement {}", movementId);
        List<MovementTracking> history = trackingRepository.findByMovementIdOrderByTimestampAsc(movementId);
        return ResponseEntity.ok(history);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteMovement(@PathVariable Long id) {
        log.info("Request to delete movement id={}", id);
        movementService.deleteMovement(id);
        return ResponseEntity.noContent().build();
    }
}
