-- A small fictional film catalogue for the SQL exercises.
CREATE TABLE films (id INTEGER PRIMARY KEY, title TEXT NOT NULL, minutes INTEGER NOT NULL, year INTEGER NOT NULL);
CREATE TABLE actors (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE roles (actor_id INTEGER REFERENCES actors(id), film_id INTEGER REFERENCES films(id), character TEXT NOT NULL, PRIMARY KEY (actor_id,film_id,character));
CREATE TABLE reviews (id INTEGER PRIMARY KEY, reviewer TEXT NOT NULL, film_id INTEGER REFERENCES films(id), rating INTEGER);
INSERT INTO films VALUES (1,'North Pier',85,1980),(2,'Pulse',39,2012),(3,'Blue Moon',40,1975),(4,'Skyline',15,1999),(5,'Noon',106,1990);
INSERT INTO actors VALUES (1,'Nia Ray'),(2,'Sam Paul'),(3,'Asha Roy'),(4,'Mo Fox');
INSERT INTO roles VALUES (1,1,'Lea'),(1,2,'Ana'),(2,1,'Bo'),(3,3,'Uma'),(2,2,'Ben'),(1,2,'The voice');
INSERT INTO reviews VALUES (1,'Ravi',1,NULL),(2,'Ana',1,4),(3,'Ravi',2,NULL),(4,'Leo',3,5),(5,'Leo',4,NULL),(6,'Noa',2,0);
