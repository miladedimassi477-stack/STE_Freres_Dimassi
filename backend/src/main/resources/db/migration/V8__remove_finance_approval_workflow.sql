UPDATE hrms_advance
SET approval_status = 'APPROVED',
    approved_by_user_id = NULL,
    approved_at = COALESCE(approved_at, created_at),
    review_note = NULL
WHERE approval_status IN ('PENDING', 'REJECTED');

UPDATE company_money_movement
SET approval_status = 'APPROVED',
    approved_by_user_id = NULL,
    approved_at = COALESCE(approved_at, created_at),
    review_note = NULL
WHERE approval_status IN ('PENDING', 'REJECTED');
