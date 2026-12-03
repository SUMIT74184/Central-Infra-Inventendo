package com.example.microservice1.Controller;

import com.example.microservice1.Dto.procurement.PurchaseOrderDtos.*;
import com.example.microservice1.Service.PurchaseOrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Purchase orders: DRAFT → (submit) ORDERED → (receive) PARTIALLY_RECEIVED / RECEIVED, or CANCELLED.
 * X-User-Email is set by the API gateway from the caller's token and recorded as creator/receiver.
 */
@RestController
@RequestMapping("/api/v1/purchase-orders")
@RequiredArgsConstructor
public class PurchaseOrderController {

    private final PurchaseOrderService purchaseOrderService;

    @GetMapping
    public List<PurchaseOrderResponse> list(@RequestHeader("X-Tenant-Id") String tenantId,
                                            @RequestParam(required = false) String status) {
        return purchaseOrderService.list(tenantId, status);
    }

    @GetMapping("/{id}")
    public PurchaseOrderResponse get(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        return purchaseOrderService.get(id, tenantId);
    }

    @PostMapping
    public ResponseEntity<PurchaseOrderResponse> create(@Valid @RequestBody PurchaseOrderRequest request,
                                                        @RequestHeader("X-Tenant-Id") String tenantId,
                                                        @RequestHeader(value = "X-User-Email", required = false) String user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(purchaseOrderService.create(request, tenantId, user));
    }

    /** Edit a DRAFT purchase order (header and lines are replaced). */
    @PutMapping("/{id}")
    public PurchaseOrderResponse update(@PathVariable Long id, @Valid @RequestBody PurchaseOrderRequest request,
                                        @RequestHeader("X-Tenant-Id") String tenantId) {
        return purchaseOrderService.update(id, request, tenantId);
    }

    @PostMapping("/{id}/submit")
    public PurchaseOrderResponse submit(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        return purchaseOrderService.submit(id, tenantId);
    }

    @PostMapping("/{id}/cancel")
    public PurchaseOrderResponse cancel(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        return purchaseOrderService.cancel(id, tenantId);
    }

    /** Goods receiving: adds stock and records batch/lot + expiry per line. */
    @PostMapping("/{id}/receive")
    public PurchaseOrderResponse receive(@PathVariable Long id, @Valid @RequestBody ReceiveRequest request,
                                         @RequestHeader("X-Tenant-Id") String tenantId,
                                         @RequestHeader(value = "X-User-Email", required = false) String user) {
        return purchaseOrderService.receive(id, request, tenantId, user);
    }

    @GetMapping("/{id}/receipts")
    public List<StockReceiptResponse> receipts(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        return purchaseOrderService.receipts(id, tenantId);
    }

    /** Only DRAFT purchase orders can be deleted; others are cancelled instead. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        purchaseOrderService.delete(id, tenantId);
        return ResponseEntity.noContent().build();
    }
}
