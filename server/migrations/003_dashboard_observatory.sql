CREATE TABLE IF NOT EXISTS dashboard_logbook (
    id SERIAL PRIMARY KEY,
    user_name VARCHAR(100) NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dashboard_quick_links (
    id SERIAL PRIMARY KEY,
    label VARCHAR(50) NOT NULL,
    url TEXT NOT NULL,
    icon VARCHAR(50) DEFAULT 'Link',
    color VARCHAR(100) DEFAULT 'bg-slate-600/80 hover:bg-slate-600',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Insert default quick links if empty
INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'Himawari-9', 'https://satelit.bmkg.go.id/BMKG/', 'Globe', 'bg-blue-600/80 hover:bg-blue-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);

INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'Radar Kupang', 'https://radar.bmkg.go.id/', 'Wind', 'bg-emerald-600/80 hover:bg-emerald-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);

INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'Windy.com', 'https://www.windy.com/', 'Zap', 'bg-orange-600/80 hover:bg-orange-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);

INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'ECMWF', 'https://charts.ecmwf.int/', 'FileText', 'bg-indigo-600/80 hover:bg-indigo-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);

INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'METAR/TAF', 'https://aviationweather.gov/', 'CloudRain', 'bg-sky-600/80 hover:bg-sky-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);

INSERT INTO dashboard_quick_links (label, url, icon, color) 
SELECT 'WRS-Gempa', 'https://warning.bmkg.go.id/', 'AlertTriangle', 'bg-red-600/80 hover:bg-red-600'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_quick_links);
