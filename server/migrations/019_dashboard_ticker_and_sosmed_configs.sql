CREATE TABLE IF NOT EXISTS dashboard_ticker (
  id SERIAL PRIMARY KEY,
  content TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sosmed_configs (
  id SERIAL PRIMARY KEY,
  type VARCHAR(20) UNIQUE NOT NULL,
  mandatory_indices INTEGER[] DEFAULT '{}',
  default_indices INTEGER[] DEFAULT '{}',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO sosmed_configs (type, mandatory_indices, default_indices)
VALUES
  ('harian', '{0}', '{0,1,2,3,4,5,6,7,8,9,10}'),
  ('mingguan', '{0}', '{0,1,2,3,4,5,6,7}')
ON CONFLICT (type) DO NOTHING;
