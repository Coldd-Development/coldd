-- Finances (2026-12-13): screen recordings can be kept as receipts (a payment made in a
-- Discord ticket has no PDF). The bucket takes mp4, webm and mov videos, and its size cap
-- goes from 10 MB to 50 MB, the most the free plan allows for one file. The page still
-- holds images and PDFs to 10 MB and shrinks a bigger video in the browser before upload.
update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'application/pdf', 'text/plain',
                                  'video/mp4', 'video/webm', 'video/quicktime']
 where id = 'finance-receipts';
