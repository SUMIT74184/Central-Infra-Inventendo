package org.example.auth.Repository;

import org.example.auth.Entity.Invitation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface InvitationRepository extends JpaRepository<Invitation, String> {

    Optional<Invitation> findByTokenHash(String tokenHash);

    @Query("select i from Invitation i where i.acceptedAt is null and lower(i.email) = lower(:email) and i.tenantId = :tenantId")
    List<Invitation> findPending(String email, String tenantId);

    @Query("select i from Invitation i where i.acceptedAt is null and i.orgId = :orgId order by i.createdAt desc")
    List<Invitation> findPendingByOrg(String orgId);

    @Query("select i from Invitation i where i.acceptedAt is null and i.tenantId = :tenantId order by i.createdAt desc")
    List<Invitation> findPendingByTenant(String tenantId);

    @Query("select i from Invitation i where i.acceptedAt is null order by i.createdAt desc")
    List<Invitation> findAllPending();
}
