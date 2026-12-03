package com.example.microservice1.Controller;


import com.example.microservice1.Dto.InventoryRequest;
import com.example.microservice1.Dto.InventoryResponse;
import com.example.microservice1.Service.InventoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/inventory")
@RequiredArgsConstructor
@ResponseStatus(HttpStatus.OK)
public class InventoryController {

    private final InventoryService inventoryService;
    private final com.example.microservice1.Service.InventoryCsvService csvService;
    private final com.example.microservice1.Service.PurchaseOrderService purchaseOrderService;

    @PostMapping
    public ResponseEntity<InventoryResponse> createInventory(
            @Valid @RequestBody InventoryRequest request,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        InventoryResponse response = inventoryService.createInventory(request, tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /** Distinct tenants that own inventory — used by the Stock Transfer Agent */
    @GetMapping("/tenants")
    public ResponseEntity<List<String>> getTenantIds() {
        return ResponseEntity.ok(inventoryService.getTenantIds());
    }

    /** Every inventory row of a tenant (unpaged) — used by the Stock Transfer Agent */
    @GetMapping("/all")
    public ResponseEntity<List<InventoryResponse>> getAllInventoryForTenant(
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        return ResponseEntity.ok(inventoryService.getAllInventoryForTenant(tenantId));
    }

    /** Whether a SKU has enough available stock, optionally at a specific warehouse — used by the Order Router */
    @GetMapping("/check-availability")
    public ResponseEntity<Boolean> checkAvailabilityAtWarehouse(
            @RequestParam String sku,
            @RequestParam Integer quantity,
            @RequestParam(required = false) String warehouseId,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        return ResponseEntity.ok(inventoryService.isAvailableAt(sku, quantity, warehouseId, tenantId));
    }

    /** All products and stock levels as CSV (opens in Excel / Google Sheets). */
    @GetMapping(value = "/export", produces = "text/csv")
    public void exportCsv(@RequestHeader("X-Tenant-Id") String tenantId,
                          jakarta.servlet.http.HttpServletResponse response) throws java.io.IOException {
        response.setContentType("text/csv; charset=UTF-8");
        response.setHeader("Content-Disposition", "attachment; filename=\"inventory-"
                + java.time.LocalDate.now() + ".csv\"");
        csvService.export(tenantId, response.getWriter());
    }

    /**
     * Upsert products and stock from CSV (same columns as the export). dryRun=true validates
     * without saving. Returns per-row errors; valid rows are applied even if others fail.
     */
    @PostMapping(value = "/import", consumes = "multipart/form-data")
    public ResponseEntity<com.example.microservice1.Dto.procurement.ImportResult> importCsv(
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file,
            @RequestParam(defaultValue = "false") boolean dryRun,
            @RequestHeader("X-Tenant-Id") String tenantId) throws java.io.IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("The uploaded file is empty");
        }
        return ResponseEntity.ok(csvService.importCsv(file.getInputStream(), tenantId, dryRun));
    }

    /** Received batches expiring within the next {@code days} days (already expired included). */
    @GetMapping("/expiring")
    public ResponseEntity<List<com.example.microservice1.Dto.procurement.PurchaseOrderDtos.StockReceiptResponse>> expiring(
            @RequestParam(defaultValue = "30") int days,
            @RequestHeader("X-Tenant-Id") String tenantId) {
        return ResponseEntity.ok(purchaseOrderService.expiring(days, tenantId));
    }

    /** Batches/lots received for a SKU, newest first. */
    @GetMapping("/{sku}/batches")
    public ResponseEntity<List<com.example.microservice1.Dto.procurement.PurchaseOrderDtos.StockReceiptResponse>> batches(
            @PathVariable String sku,
            @RequestHeader("X-Tenant-Id") String tenantId) {
        return ResponseEntity.ok(purchaseOrderService.batchesForSku(sku, tenantId));
    }

    @GetMapping("/{sku}")
    public ResponseEntity<InventoryResponse> getInventoryBySku(
            @PathVariable String sku,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        InventoryResponse response = inventoryService.getInventoryBySku(sku, tenantId);
        return ResponseEntity.ok(response);
    }

    @GetMapping
    public ResponseEntity<org.springframework.data.domain.Page<InventoryResponse>> getAllInventory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        org.springframework.data.domain.Page<InventoryResponse> response = inventoryService.getAllInventory(page, size, tenantId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/warehouse/{warehouseId}")
    public ResponseEntity<org.springframework.data.domain.Page<InventoryResponse>> getInventoryByWareHouse(
            @PathVariable String warehouseId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        org.springframework.data.domain.Page<InventoryResponse> response = inventoryService.getInventoryByWarehouse(warehouseId, page, size, tenantId);
        return  ResponseEntity.ok(response);

    }
    @GetMapping("/low-stock")
    public ResponseEntity<List<InventoryResponse>> getLowStocksItems(
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        List<InventoryResponse>response = inventoryService.getLowStockItems(tenantId);
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{sku}/quantity")
    public ResponseEntity<InventoryResponse> updateQuantity(
            @PathVariable String sku,
            @RequestBody Map<String,Integer> request,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        InventoryResponse response = inventoryService.updateQuantity(sku,request.get("quantity"), tenantId);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{sku}/check")
    public ResponseEntity<Map<String,Boolean>> checkAvailability(
            @PathVariable String sku,
            @RequestParam Integer quantity,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        boolean available = inventoryService.checkAvailability(sku,quantity, tenantId);
        return ResponseEntity.ok(Map.of("available",available));
    }

    @PostMapping("/{sku}/reserve")
    public ResponseEntity<Void> reserveStock(
            @PathVariable String sku,
            @RequestBody Map<String,Integer> request,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        inventoryService.reserveStock(sku,request.get("quantity"), tenantId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{sku}/release")
    public ResponseEntity<Void> releaseStock(
            @PathVariable String sku,
            @RequestBody Map<String,Integer> request,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        inventoryService.releaseReservedStock(sku,request.get("quantity"), tenantId);
        return ResponseEntity.ok().build();
    }
    @PostMapping("/{sku}/cancel-reservation")
    public ResponseEntity<Void>cancelReservation(
            @PathVariable String sku,
            @RequestParam Integer quantity,
            @RequestHeader("X-Tenant-Id") String tenantId
    ){
        inventoryService.cancelReservation(sku,quantity, tenantId);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/{sku}")
    public ResponseEntity<InventoryResponse> updateInventory(
            @PathVariable String sku,
            @RequestBody InventoryRequest request,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        InventoryResponse response = inventoryService.updateInventory(sku, request, tenantId);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{sku}")
    public ResponseEntity<Void> deleteInventory(
            @PathVariable String sku,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        inventoryService.deleteInventory(sku, tenantId);
        return ResponseEntity.noContent().build();
    }

    // ---- Endpoints used by the order service. Products are looked up by id *within the caller's
    // ---- tenant*; an id belonging to another tenant is reported as not found.

    @GetMapping("/product/{productId}")
    public ResponseEntity<InventoryResponse> getInventoryById(
            @PathVariable Long productId,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        return ResponseEntity.ok(inventoryService.getInventoryById(productId, tenantId));
    }

    /** Reserve stock for an order line. 409 if not enough is available. */
    @PutMapping("/reserve/{productId}")
    public ResponseEntity<Boolean> reserveStockById(
            @PathVariable Long productId,
            @RequestParam("quantity") Integer quantity,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        inventoryService.reserveStockById(productId, quantity, tenantId);
        return ResponseEntity.ok(true);
    }

    /** Order cancelled or failed: give the reserved units back. On-hand stock is unchanged. */
    @PutMapping("/cancel-reservation/{productId}")
    public ResponseEntity<Void> cancelReservationById(
            @PathVariable Long productId,
            @RequestParam("quantity") Integer quantity,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        inventoryService.cancelReservationById(productId, quantity, tenantId);
        return ResponseEntity.ok().build();
    }

    /** Reserved units shipped: on-hand and reserved both go down. Not for cancellations. */
    @PutMapping("/release/{productId}")
    public ResponseEntity<Void> releaseStockById(
            @PathVariable Long productId,
            @RequestParam("quantity") Integer quantity,
            @RequestHeader("X-Tenant-Id") String tenantId
    ) {
        inventoryService.releaseReservedStockById(productId, quantity, tenantId);
        return ResponseEntity.ok().build();
    }

}
