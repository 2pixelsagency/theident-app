-- "Upload finished" notifications (written server-side by /api/notify-upload), and bigger reel uploads on Supabase Pro
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array['job_match','connection','application','message','profile_view','system','digs','upload']));
update storage.buckets set file_size_limit = 524288000 where id = 'reels';
