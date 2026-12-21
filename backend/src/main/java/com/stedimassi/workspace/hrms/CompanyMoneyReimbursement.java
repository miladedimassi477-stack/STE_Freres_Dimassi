package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "company_money_reimbursement")
public class CompanyMoneyReimbursement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_user_id", nullable = false)
    private AppUser member;

    @Column(nullable = false, precision = 13, scale = 3)
    private BigDecimal amount;

    @Column(name = "reimbursed_on", nullable = false)
    private LocalDate reimbursedOn;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reimbursed_by_user_id", nullable = false)
    private AppUser reimbursedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected CompanyMoneyReimbursement() {
    }

    public CompanyMoneyReimbursement(
            AppUser member,
            BigDecimal amount,
            LocalDate reimbursedOn,
            AppUser reimbursedBy
    ) {
        this.member = member;
        this.amount = amount;
        this.reimbursedOn = reimbursedOn;
        this.reimbursedBy = reimbursedBy;
    }

    public void update(BigDecimal amount, LocalDate reimbursedOn) {
        this.amount = amount;
        this.reimbursedOn = reimbursedOn;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public AppUser getMember() {
        return member;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getReimbursedOn() {
        return reimbursedOn;
    }

    public AppUser getReimbursedBy() {
        return reimbursedBy;
    }
}
