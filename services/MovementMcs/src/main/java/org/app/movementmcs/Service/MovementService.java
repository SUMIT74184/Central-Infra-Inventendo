package org.app.movementmcs.Service;

import org.springframework.transaction.annotation.Transactional;
import lombok.extern.slf4j.Slf4j;
import org.app.movementmcs.Dto.MovementRequest;
import org.app.movementmcs.Dto.MovementResponse;
import org.app.movementmcs.Dto.StockUpdateEvent;
import org.app.movementmcs.Entity.StockMovement;
import org.app.movementmcs.Repository.StockMovementRepository;
import org.app.movementmcs.Repository.MovementTrackingRepository;
import org.app.movementmcs.context.TenantContext;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

import java.util.UUID;

@Service
@Slf4j
public class MovementService {

    private final StockMovementRepository movementRepository;
    private final KafkaEventProducer kafkaEventProducer;
    private final CacheService cacheService;
    private final MovementTrackingRepository trackingRepository;

    public MovementService(
            StockMovementRepository movementRepository,
            KafkaEventProducer kafkaEventProducer,
            CacheService cacheService,
            MovementTrackingRepository trackingRepository) {
        this.movementRepository = movementRepository;
        this.kafkaEventProducer = kafkaEventProducer;
        this.cacheService = cacheService;
        this.trackingRepository = trackingRepository;
    }

    @Transactional
    public MovementResponse createMovement(MovementRequest request) {
        String tenantId = TenantContext.getTenantId();

        var existingMovement = movementRepository.findByTenantIdAndIdempotencyKey(
                tenantId, request.getIdempotencyKey()
        );

        if (existingMovement.isPresent()) {
            log.info("Duplicate request detected: tenantId={}, idempotencyKey={}",
                    tenantId, request.getIdempotencyKey());
            return mapToResponse(existingMovement.get());
        }

        StockMovement movement = StockMovement.builder()
                .productId(request.getProductId())
                .warehouseId(request.getWarehouseId())
                .movementType(request.getMovementType())
                .quantity(request.getQuantity())
                .unitPrice(request.getUnitPrice())
                .fromLocation(request.getFromLocation())
                .toLocation(request.getToLocation())
                .reason(request.getReason())
                .referenceNumber(request.getReferenceNumber())
                .performedBy(request.getPerformedBy())
                .idempotencyKey(request.getIdempotencyKey())
                .status(StockMovement.MovementStatus.PENDING)
                .build();

        movement.setTenantId(tenantId);

        try {
            StockMovement savedMovement = movementRepository.save(movement);
            savedMovement.setStatus(StockMovement.MovementStatus.COMPLETED);
            savedMovement = movementRepository.save(savedMovement);

            MovementResponse response = mapToResponse(savedMovement);

            cacheService.cacheMovement(tenantId, savedMovement.getId(), response);
            cacheService.invalidateProductMovementsCache(tenantId, request.getProductId());

            StockUpdateEvent event = buildStockUpdateEvent(savedMovement);
            kafkaEventProducer.publishStockUpdateEvent(event);

            if (request.getMovementType() == StockMovement.MovementType.TRANSFER) {
                kafkaEventProducer.publishWarehouseTransferEvent(event);
            }

            log.info("Movement created successfully: tenantId={}, movementId={}, type={}, productId={}",
                    tenantId, savedMovement.getId(), request.getMovementType(), request.getProductId());

            // Automatically publish initial tracking point (Departed Warehouse)
            try {
                String fromLoc = request.getFromLocation();
                if (fromLoc != null && !fromLoc.trim().isEmpty()) {
                    double[] coords = getCoordinates(fromLoc);
                    org.app.movementmcs.Dto.MovementTrackingEvent trackingEvent = org.app.movementmcs.Dto.MovementTrackingEvent.builder()
                            .movementId(savedMovement.getId())
                            .latitude(coords[0])
                            .longitude(coords[1])
                            .status("DEPARTED_WAREHOUSE")
                            .timestamp(LocalDateTime.now())
                            .build();
                    kafkaEventProducer.publishMovementTrackingEvent(trackingEvent);
                    log.info("Automatically published initial DEPARTED_WAREHOUSE tracking event for movement {}", savedMovement.getId());
                }
            } catch (Exception e) {
                log.error("Failed to publish initial tracking event for movement {}", savedMovement.getId(), e);
            }

            return response;

        } catch (Exception e) {
            log.error("Failed to create movement: tenantId={}, idempotencyKey={}, error={}",
                    tenantId, request.getIdempotencyKey(), e.getMessage(), e);
            throw new RuntimeException("Failed to create movement", e);
        }
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> getAllMovements() {
        String tenantId = TenantContext.getTenantId();
        List<StockMovement> movements = movementRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return movements.stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> getMovementsByProduct(Long productId) {
        String tenantId = TenantContext.getTenantId();

        List<MovementResponse> cached = cacheService.getProductMovementsFromCache(tenantId, productId);
        if (cached != null) {
            return cached;
        }

        List<StockMovement> movements = movementRepository
                .findByTenantIdAndProductIdOrderByCreatedAtDesc(tenantId, productId);

        List<MovementResponse> responses = movements.stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());

        cacheService.cacheProductMovements(tenantId, productId, responses);

        return responses;
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> getMovementsByWarehouse(Long warehouseId) {
        String tenantId = TenantContext.getTenantId();

        List<StockMovement> movements = movementRepository
                .findByTenantIdAndWarehouseIdOrderByCreatedAtDesc(tenantId, warehouseId);

        return movements.stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> getMovementsByDateRange(LocalDateTime startDate, LocalDateTime endDate) {
        String tenantId = TenantContext.getTenantId();

        List<StockMovement> movements = movementRepository
                .findMovementsByDateRange(tenantId, startDate, endDate);

        return movements.stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    private MovementResponse mapToResponse(StockMovement movement) {
        return MovementResponse.builder()
                .id(movement.getId())
                .tenantId(movement.getTenantId())
                .productId(movement.getProductId())
                .warehouseId(movement.getWarehouseId())
                .movementType(movement.getMovementType())
                .quantity(movement.getQuantity())
                .unitPrice(movement.getUnitPrice())
                .fromLocation(movement.getFromLocation())
                .toLocation(movement.getToLocation())
                .reason(movement.getReason())
                .referenceNumber(movement.getReferenceNumber())
                .performedBy(movement.getPerformedBy())
                .idempotencyKey(movement.getIdempotencyKey())
                .status(movement.getStatus())
                .createdAt(movement.getCreatedAt())
                .updatedAt(movement.getUpdatedAt())
                .build();
    }

    private StockUpdateEvent buildStockUpdateEvent(StockMovement movement) {
        return StockUpdateEvent.builder()
                .tenantId(movement.getTenantId())
                .productId(movement.getProductId())
                .warehouseId(movement.getWarehouseId())
                .movementType(movement.getMovementType())
                .quantity(movement.getQuantity())
                .fromLocation(movement.getFromLocation())
                .toLocation(movement.getToLocation())
                .referenceNumber(movement.getReferenceNumber())
                .performedBy(movement.getPerformedBy())
                .timestamp(LocalDateTime.now())
                .eventId(UUID.randomUUID().toString())
                .build();
    }

    @Transactional
    public void deleteMovement(Long id) {
        String tenantId = TenantContext.getTenantId();
        StockMovement movement = movementRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Movement not found with id: " + id));
        if (!movement.getTenantId().equals(tenantId)) {
            throw new RuntimeException("Unauthorized deletion of movement");
        }

        // Delete tracking points
        trackingRepository.deleteByMovementId(id);

        // Delete movement
        movementRepository.delete(movement);

        // Invalidate cache
        cacheService.invalidateMovementCache(tenantId, id);
        cacheService.invalidateProductMovementsCache(tenantId, movement.getProductId());

        log.info("Deleted movement: tenantId={}, movementId={}", tenantId, id);
    }

    private double[] getCoordinates(String locationName) {
        String normalized = locationName == null ? "" : locationName.toLowerCase().trim();
        if (normalized.contains("mumbai")) return new double[]{19.0760, 72.8777};
        if (normalized.contains("bangalore") || normalized.contains("banglore")) return new double[]{12.9716, 77.5946};
        if (normalized.contains("delhi")) return new double[]{28.6139, 77.2090};
        if (normalized.contains("pune")) return new double[]{18.5204, 73.8567};
        if (normalized.contains("chennai")) return new double[]{13.0827, 80.2707};
        if (normalized.contains("hyderabad")) return new double[]{17.3850, 78.4867};
        if (normalized.contains("kolkata")) return new double[]{22.5726, 88.3639};
        
        return new double[]{19.0760, 72.8777}; // Default Mumbai
    }
}