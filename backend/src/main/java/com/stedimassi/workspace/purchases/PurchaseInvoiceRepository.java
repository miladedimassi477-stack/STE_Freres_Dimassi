package com.stedimassi.workspace.purchases;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PurchaseInvoiceRepository extends JpaRepository<PurchaseInvoice, Long> {
    @Query("""
            select distinct facture
            from PurchaseInvoice facture
            left join fetch facture.payments
            order by facture.factureDate desc, facture.id desc
            """)
    List<PurchaseInvoice> findAllWithPayments();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select facture from PurchaseInvoice facture where facture.id = :id")
    Optional<PurchaseInvoice> findByIdForUpdate(@Param("id") Long id);
}
