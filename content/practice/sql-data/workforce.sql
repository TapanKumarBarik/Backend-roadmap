CREATE TABLE departments (dept_id INTEGER PRIMARY KEY, department TEXT, city TEXT, country TEXT, region TEXT);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, dept_id INTEGER, role TEXT, salary INTEGER, manager_id INTEGER, hired TEXT, birth TEXT, ended TEXT);
CREATE TABLE jobs (employee_id INTEGER, started TEXT, job TEXT, pay INTEGER, PRIMARY KEY(employee_id,started));
CREATE TABLE bonuses (employee_id INTEGER PRIMARY KEY, bonus INTEGER);
CREATE TABLE badges (employee_id INTEGER PRIMARY KEY, badge TEXT);
INSERT INTO departments VALUES (1,'Sales','Seattle','US','Americas'),(2,'Human Resources','Paris','FR','Europe'),(3,'Data','Seattle','US','Americas'),(4,'Research','Oslo','NO','Europe'),(5,'Finance','Lima','PE','Americas');
INSERT INTO employees VALUES
(101,'Mia',1,'Sales Lead',15000,NULL,'2010-05-01','1980-10-10',NULL),
(102,'Ari',1,'Sales Rep',9000,101,'2000-01-01','1974-05-06',NULL),
(103,'Bo',1,'Analyst',10000,101,'2024-10-01','1996-01-01',NULL),
(104,'Cy',1,'Sales Rep',9000,101,'2020-04-14','1995-07-15',NULL),
(105,'Dee',2,'Partner',12000,NULL,'1999-12-31','1970-02-10','2024-04-05'),
(106,'Eli',2,'Recruiter',8000,105,'2024-01-01','1996-01-02',NULL),
(107,'Fay',3,'Engineer',13000,108,'2024-11-05','1997-01-01',NULL),
(108,'Gio',3,'Lead',15000,NULL,'2012-03-20','1984-04-15',NULL),
(109,'Han',5,'Accountant',11000,NULL,'2019-02-10','1988-06-01',NULL),
(110,'Ira',NULL,'Analyst',7000,NULL,'2023-06-01','1995-09-15','2024-06-01');
INSERT INTO jobs VALUES (101,'2010-05-01','Sales Rep',7000),(101,'2017-02-01','Sales Lead',15000),(107,'2024-11-05','Engineer',13000),(109,'2019-02-10','Accountant',11000);
INSERT INTO bonuses VALUES (101,1000),(102,400),(104,2000),(106,0);
INSERT INTO badges VALUES (101,'A9'),(105,'B2'),(107,'C5');
