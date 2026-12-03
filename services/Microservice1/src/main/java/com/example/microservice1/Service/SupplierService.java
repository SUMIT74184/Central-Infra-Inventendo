package com.example.microservice1.Service;

import com.example.microservice1.Dto.procurement.SupplierDtos.SupplierRequest;
import com.example.microservice1.Dto.procurement.SupplierDtos.SupplierResponse;
import com.example.microservice1.Exception.ConflictException;
import com.example.microservice1.Exception.ResourceNotFoundException;
import com.example.microservice1.Repository.SupplierRepository;
import com.example.microservice1.model.Supplier;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class SupplierService {

    private final SupplierRepository supplierRepository;

    @Transactional(readOnly = true)
    public List<SupplierResponse> list(String tenantId, boolean includeInactive) {
        List<Supplier> suppliers = includeInactive
                ? supplierRepository.findByTenantIdOrderByNameAsc(tenantId)
                : supplierRepository.findByTenantIdAndActiveTrueOrderByNameAsc(tenantId);
        return suppliers.stream().map(SupplierResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public SupplierResponse get(Long id, String tenantId) {
        return SupplierResponse.from(find(id, tenantId));
    }

    @Transactional
    public SupplierResponse create(SupplierRequest request, String tenantId) {
        String code = request.code().trim();
        if (supplierRepository.existsByTenantIdAndCodeIgnoreCase(tenantId, code)) {
            throw new ConflictException("A supplier with code " + code + " already exists");
        }
        Supplier supplier = new Supplier();
        supplier.setTenantId(tenantId);
        apply(supplier, request);
        return SupplierResponse.from(supplierRepository.save(supplier));
    }

    @Transactional
    public SupplierResponse update(Long id, SupplierRequest request, String tenantId) {
        Supplier supplier = find(id, tenantId);
        if (supplierRepository.existsByTenantIdAndCodeIgnoreCaseAndIdNot(tenantId, request.code().trim(), id)) {
            throw new ConflictException("A supplier with code " + request.code().trim() + " already exists");
        }
        apply(supplier, request);
        return SupplierResponse.from(supplierRepository.save(supplier));
    }

    /** Suppliers are deactivated, not deleted, so purchase-order history keeps its supplier. */
    @Transactional
    public void deactivate(Long id, String tenantId) {
        Supplier supplier = find(id, tenantId);
        supplier.setActive(false);
        supplierRepository.save(supplier);
    }

    Supplier find(Long id, String tenantId) {
        return supplierRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier " + id + " not found"));
    }

    private static void apply(Supplier s, SupplierRequest r) {
        s.setCode(r.code().trim());
        s.setName(r.name().trim());
        s.setContactName(r.contactName());
        s.setEmail(r.email());
        s.setPhone(r.phone());
        s.setAddress(r.address());
        s.setTaxId(r.taxId());
        s.setPaymentTermsDays(r.paymentTermsDays());
        s.setLeadTimeDays(r.leadTimeDays());
        s.setNotes(r.notes());
        if (r.active() != null) {
            s.setActive(r.active());
        }
    }
}
