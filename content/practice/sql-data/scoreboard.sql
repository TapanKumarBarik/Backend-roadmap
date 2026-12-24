CREATE TABLE matches (player TEXT, game_id INTEGER, result TEXT, PRIMARY KEY(player,game_id));
CREATE TABLE traffic (id INTEGER PRIMARY KEY, visitors INTEGER);
CREATE TABLE championships (season INTEGER PRIMARY KEY, australian TEXT, french TEXT, wimbledon TEXT, us TEXT);
INSERT INTO matches VALUES ('Ana',1,'W'),('Ana',2,'W'),('Ana',3,'L'),('Ana',5,'W'),('Bo',1,'L'),('Bo',2,'D'),('Cy',1,'W'),('Cy',2,'W'),('Cy',3,'W');
INSERT INTO traffic VALUES (1,99),(2,100),(3,135),(4,160),(5,142),(6,80),(7,112),(9,120),(10,111);
INSERT INTO championships VALUES (2023,'Ana','Bo','Ana','Cy'),(2024,'Bo','Bo','Cy','Dee');
