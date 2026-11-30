-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Requests table
CREATE TABLE IF NOT EXISTS requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_number VARCHAR(50) UNIQUE NOT NULL,
  building VARCHAR(20) NOT NULL,
  entrance INTEGER NOT NULL CHECK (entrance >= 1 AND entrance <= 20),
  floor INTEGER NOT NULL CHECK (floor >= 1 AND floor <= 25),
  apartment VARCHAR(20) NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('intercom', 'access', 'cctv', 'equipment', 'other')),
  description TEXT NOT NULL,
  resident_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  consent BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'in_progress', 'done', 'rejected')),
  admin_comment TEXT,
  resolution TEXT,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  email_id VARCHAR(100),
  email_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_requests_ticket_number ON requests(ticket_number);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_building ON requests(building);
CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_resident_name ON requests(resident_name);
CREATE INDEX IF NOT EXISTS idx_requests_phone ON requests(phone);
CREATE INDEX IF NOT EXISTS idx_requests_apartment ON requests(apartment);

-- Composite indexes for common filter combinations
CREATE INDEX IF NOT EXISTS idx_requests_building_entrance ON requests(building, entrance);
CREATE INDEX IF NOT EXISTS idx_requests_status_created ON requests(status, created_at DESC);

-- RLS (Row Level Security) - Public can only INSERT, Admin (service role) can do everything
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;

-- Policy: Allow anonymous inserts (for public form)
CREATE POLICY "Allow public insert" ON requests
  FOR INSERT TO anon
  WITH CHECK (true);

-- Policy: Allow service role (admin) full access
CREATE POLICY "Allow service role full access" ON requests
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for updated_at
DROP TRIGGER IF EXISTS update_requests_updated_at ON requests;
CREATE TRIGGER update_requests_updated_at
  BEFORE UPDATE ON requests
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- View for admin statistics
CREATE OR REPLACE VIEW request_stats AS
SELECT 
  COUNT(*) FILTER (WHERE status = 'new') as new_count,
  COUNT(*) FILTER (WHERE status IN ('new', 'accepted', 'in_progress')) as pending_count,
  COUNT(*) as total_count
FROM requests;
