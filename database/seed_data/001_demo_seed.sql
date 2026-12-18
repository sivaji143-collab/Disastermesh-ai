-- DisasterMesh AI — Clearly Labeled DEMO / SIMULATED Seed Data
-- Every demo item is explicitly flagged with is_simulated = TRUE so real field data is never confused with simulated scenarios.

INSERT INTO shelters (id, name, district, address, latitude, longitude, capacity, occupancy, contact_phone, status, is_simulated)
VALUES
  ('11111111-1111-4111-8111-111111111001', 'SIMULATED: Vijayawada Govt High School Relief Camp', 'NTR District', 'MG Road, Vijayawada (SIMULATED DEMO)', 16.5062, 80.6480, 350, 210, '+91-866-000-0101', 'OPEN', TRUE),
  ('11111111-1111-4111-8111-111111111002', 'SIMULATED: Guntur Polytechnic Shelter Hub', 'Guntur', 'Ring Road, Guntur (SIMULATED DEMO)', 16.3067, 80.4365, 240, 185, '+91-863-000-0102', 'OPEN', TRUE),
  ('11111111-1111-4111-8111-111111111003', 'SIMULATED: Mangalagiri Community Hall', 'Guntur', 'NH-16 Service Rd, Mangalagiri (SIMULATED DEMO)', 16.4307, 80.5680, 180, 176, '+91-864-000-0103', 'NEAR_CAPACITY', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO resources (id, shelter_id, resource_type, item_name, quantity, unit, request_status, is_simulated)
VALUES
  ('22222222-2222-4222-8222-222222222001', '11111111-1111-4111-8111-111111111001', 'WATER', 'Potable Water Cans (20L)', 140, 'cans', 'STOCKED', TRUE),
  ('22222222-2222-4222-8222-222222222002', '11111111-1111-4111-8111-111111111001', 'MEDICAL', 'First Aid & ORS Trauma Kits', 38, 'kits', 'LOW_STOCK', TRUE),
  ('22222222-2222-4222-8222-222222222003', '11111111-1111-4111-8111-111111111002', 'FOOD', 'Ready-to-Eat Dry Ration Packs', 420, 'packs', 'STOCKED', TRUE),
  ('22222222-2222-4222-8222-222222222004', '11111111-1111-4111-8222-222222222003', 'POWER', 'Solar Lantern & Battery Banks', 15, 'units', 'REQUESTED', TRUE)
ON CONFLICT DO NOTHING;
