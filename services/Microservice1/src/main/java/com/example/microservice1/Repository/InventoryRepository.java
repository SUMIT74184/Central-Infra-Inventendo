package com.example.microservice1.Repository;

import com.example.microservice1.model.Inventory;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface InventoryRepository extends JpaRepository<Inventory,Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Inventory i WHERE i.sku = :sku AND i.tenantId = :tenantId")
    Optional<Inventory>findBySkuWithLockAndTenantId(@Param("sku")String sku, @Param("tenantId") String tenantId);

    Optional<Inventory>findBySkuAndTenantId(String sku, String tenantId);

    boolean existsBySkuAndTenantId(String sku, String tenantId);

    @Query("SELECT COUNT(DISTINCT i.sku) FROM Inventory i WHERE i.tenantId = :tenantId")
    long countDistinctSkusByTenantId(@Param("tenantId") String tenantId);

    org.springframework.data.domain.Page<Inventory> findByTenantId(String tenantId, org.springframework.data.domain.Pageable pageable);

    org.springframework.data.domain.Page<Inventory> findByWarehouseIdAndTenantId(String warehouseId, String tenantId, org.springframework.data.domain.Pageable pageable);

    @Query("SELECT i FROM Inventory i WHERE i.tenantId = :tenantId AND i.quantity <= i.reorderLevel And i.inventoryStatus='ACTIVE'")
    List<Inventory> findLowStocksItemsByTenantId(@Param("tenantId") String tenantId);

    @Query("SELECT i FROM Inventory i WHERE i.warehouseId = :warehouseId AND i.inventoryStatus = 'ACTIVE'")
    List<Inventory> findActiveByWarehouse(@Param("warehouseId") String warehouseId);

    List<Inventory> findByTenantIdOrderBySkuAsc(String tenantId);

    List<Inventory> findBySkuInAndTenantId(java.util.Collection<String> skus, String tenantId);

    Optional<Inventory> findByIdAndTenantId(Long id, String tenantId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Inventory i WHERE i.id = :id AND i.tenantId = :tenantId")
    Optional<Inventory> findByIdWithLockAndTenantId(@Param("id") Long id, @Param("tenantId") String tenantId);

    @Query("SELECT DISTINCT i.tenantId FROM Inventory i")
    List<String> findDistinctTenantIds();
}
