INSERT INTO company_money_movement (
  direction,
  money_pool,
  category,
  amount,
  occurred_on,
  description,
  created_by_user_id
)
SELECT
  'OUTFLOW',
  'BUREAU',
  'USER_REIMBURSEMENT',
  reimbursement.amount,
  reimbursement.reimbursed_on,
  CONCAT('Remboursement historique - ', member.display_name),
  reimbursement.reimbursed_by_user_id
FROM company_money_reimbursement reimbursement
JOIN app_user member ON member.id = reimbursement.member_user_id;
