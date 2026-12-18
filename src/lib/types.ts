export type Role = 'super_admin'|'clinic_admin'|'receptionist'|'dentist'|'dental_assistant'|'accountant'|'inventory_manager'|'patient'
export type Patient = { id:string; patient_code:string; full_name:string; phone:string|null; email:string|null; date_of_birth:string|null; gender:string|null; created_at:string }
export type Appointment = { id:string; patient_id:string; dentist_id:string|null; starts_at:string; duration_minutes:number; status:string; reason:string|null; patients?:{full_name:string}; }
export type Invoice = { id:string; invoice_number:string; patient_id:string; total_amount:number; paid_amount:number; status:string; issued_at:string; patients?:{full_name:string} }
export type Staff = { id:string; full_name:string; job_title:string; email:string|null; phone:string|null; active:boolean }
export type InventoryItem = { id:string; name:string; sku:string|null; quantity:number; minimum_quantity:number; unit:string; }
