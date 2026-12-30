package com.stedimassi.workspace.purchases;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PurchasePaymentRepository extends JpaRepository<PurchasePayment, Long> {
    Optional<PurchasePayment> findByIdAndFacture_Id(Long id, Long factureId);
}
