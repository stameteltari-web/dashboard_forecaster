INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active)
SELECT
  'nowcasting',
  1,
  'Slide 1 - Peta Nowcasting',
  '<!DOCTYPE html><html><body style="margin:0;width:1080px;height:1080px;background:#0b2246;color:#fff;font-family:Segoe UI,Arial,sans-serif;padding:48px;box-sizing:border-box;"><h2>PERINGATAN DINI CUACA - <%= data.wilayah %></h2><p><%= computed.waktu_berlaku %> | <%= data.fenomena %></p><div><%= data.narrative_plain %></div></body></html>',
  '{}'::jsonb,
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM infographic_templates WHERE form_id = 'nowcasting' AND slide_order = 1
);

INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active)
SELECT
  'nowcasting',
  2,
  'Slide 2 - Narasi Nowcasting',
  '<!DOCTYPE html><html><body style="margin:0;width:1080px;height:1080px;background:#0b2246;color:#fff;font-family:Segoe UI,Arial,sans-serif;padding:48px;box-sizing:border-box;"><h2>NARASI PERINGATAN DINI CUACA</h2><pre style="white-space:pre-wrap;font-size:24px;"><%= data.narrative_plain %></pre></body></html>',
  '{}'::jsonb,
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM infographic_templates WHERE form_id = 'nowcasting' AND slide_order = 2
);
