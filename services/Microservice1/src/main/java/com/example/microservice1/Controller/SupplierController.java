package com.example.microservice1.Controller;

import com.example.microservice1.Dto.procurement.SupplierDtos.SupplierRequest;
import com.example.microservice1.Dto.procurement.SupplierDtos.SupplierResponse;
import com.example.microservice1.Service.SupplierService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/suppliers")
@RequiredArgsConstructor
public class SupplierController {

    private final SupplierService supplierService;

    @GetMapping
    public List<SupplierResponse> list(@RequestHeader("X-Tenant-Id") String tenantId,
                                       @RequestParam(defaultValue = "false") boolean includeInactive) {
        return supplierService.list(tenantId, includeInactive);
    }

    @GetMapping("/{id}")
    public SupplierResponse get(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        return supplierService.get(id, tenantId);
    }

    @PostMapping
    public ResponseEntity<SupplierResponse> create(@Valid @RequestBody SupplierRequest request,
                                                   @RequestHeader("X-Tenant-Id") String tenantId) {
        return ResponseEntity.status(HttpStatus.CREATED).body(supplierService.create(request, tenantId));
    }

    @PutMapping("/{id}")
    public SupplierResponse update(@PathVariable Long id, @Valid @RequestBody SupplierRequest request,
                                   @RequestHeader("X-Tenant-Id") String tenantId) {
        return supplierService.update(id, request, tenantId);
    }

    /** Deactivates the supplier (kept for purchase-order history). */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deactivate(@PathVariable Long id, @RequestHeader("X-Tenant-Id") String tenantId) {
        supplierService.deactivate(id, tenantId);
        return ResponseEntity.noContent().build();
    }
}
