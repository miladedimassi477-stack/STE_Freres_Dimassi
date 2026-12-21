package com.stedimassi.workspace.hrms;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.stedimassi.workspace.user.AppUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "historical_spending_state")
public class HistoricalSpendingState {
    public static final long SINGLETON_ID = 1L;

    @Id
    private Long id = SINGLETON_ID;

    @Column(nullable = false)
    private boolean closed;

    @Column(name = "settlement_amount", nullable = false, precision = 13, scale = 3)
    private BigDecimal settlementAmount = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "settled_member_user_id")
    private AppUser settledMember;

    @Column(name = "settled_on")
    private LocalDate settledOn;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "settled_by_user_id")
    private AppUser settledBy;

    protected HistoricalSpendingState() {
    }

    public void settle(BigDecimal amount, AppUser member, LocalDate date, AppUser administrator) {
        closed = true;
        settlementAmount = amount;
        settledMember = member;
        settledOn = date;
        settledBy = administrator;
    }

    public Long getId() {
        return id;
    }

    public boolean isClosed() {
        return closed;
    }

    public BigDecimal getSettlementAmount() {
        return settlementAmount;
    }

    public AppUser getSettledMember() {
        return settledMember;
    }

    public LocalDate getSettledOn() {
        return settledOn;
    }

    public AppUser getSettledBy() {
        return settledBy;
    }
}
