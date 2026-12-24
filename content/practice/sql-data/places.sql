CREATE TABLE countries (code TEXT PRIMARY KEY, country TEXT, continent TEXT);
CREATE TABLE cities (id INTEGER PRIMARY KEY, city TEXT, country_code TEXT);
INSERT INTO countries VALUES ('KE','Kenya','Africa'),('GH','Ghana','Africa'),('FR','France','Europe');
INSERT INTO cities VALUES (1,'Accra','GH'),(2,'Nairobi','KE'),(3,'Paris','FR');
