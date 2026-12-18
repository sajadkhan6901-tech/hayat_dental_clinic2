-- Rename the seeded clinic setting without overwriting a custom clinic name.
update public.clinic_settings
set setting_value = '"Hayat Dental Clinic"'::jsonb,
    updated_at = now()
where setting_key = 'clinic_name'
  and setting_value = '"Ayat Dental Clinic"'::jsonb;
