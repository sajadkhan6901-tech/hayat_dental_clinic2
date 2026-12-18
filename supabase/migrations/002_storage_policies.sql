-- Create a private bucket named patient-files in Supabase Storage first.
insert into storage.buckets (id,name,public) values ('patient-files','patient-files',false)
on conflict (id) do update set public=false;

create policy "Clinic staff can upload patient files" on storage.objects
for insert to authenticated with check (
 bucket_id = 'patient-files' and public.has_clinic_role(array['super_admin','clinic_admin','dentist','dental_assistant'])
);
create policy "Clinic staff can read patient files" on storage.objects
for select to authenticated using (
 bucket_id = 'patient-files' and public.has_clinic_role(array['super_admin','clinic_admin','dentist','dental_assistant'])
);
create policy "Clinic admins can delete patient files" on storage.objects
for delete to authenticated using (
 bucket_id = 'patient-files' and public.has_clinic_role(array['super_admin','clinic_admin'])
);
