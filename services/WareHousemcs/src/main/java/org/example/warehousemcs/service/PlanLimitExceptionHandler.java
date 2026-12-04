package org.example.warehousemcs.service;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

@RestControllerAdvice
public class PlanLimitExceptionHandler {

    @ExceptionHandler(TenantPlanClient.PlanLimitExceededException.class)
    public ResponseEntity<Map<String, Object>> handlePlanLimitExceeded(TenantPlanClient.PlanLimitExceededException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                "status", HttpStatus.FORBIDDEN.value(),
                "error", "plan_limit_exceeded",
                "message", ex.getMessage()));
    }

    @ExceptionHandler(DuplicateWarehouseException.class)
    public ResponseEntity<Map<String, Object>> handleDuplicate(DuplicateWarehouseException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "status", HttpStatus.CONFLICT.value(),
                "error", "duplicate_warehouse_code",
                "message", ex.getMessage()));
    }
}
