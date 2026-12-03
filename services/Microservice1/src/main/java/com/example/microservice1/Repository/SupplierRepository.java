package com.example.microservice1.Repository;

import com.example.microservice1.model.Supplier;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {

    List<Supplier> findByTenantIdOrderByNameAsc(String tenantId);

    List<Supplier> findByTenantIdAndActiveTrueOrderByNameAsc(String tenantId);

    Optional<Supplier> findByIdAndTenantId(Long id, String tenantId);

    boolean existsByTenantIdAndCodeIgnoreCase(String tenantId, String code);

    boolean existsByTenantIdAndCodeIgnoreCaseAndIdNot(String tenantId, String code, Long id);
}
