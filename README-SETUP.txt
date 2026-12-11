STAFFHUB - HOW TO SET UP (Windows)

1. Make a NEW EMPTY folder, for example  S:\staffhub-new
2. Extract this zip INTO that folder. After extracting, you must see these
   directly inside S:\staffhub-new :

       server.js        package.json      seed.js
       routes\          models\           middleware\
       utils\           public\           .env.example

   (server.js and routes must be in the SAME folder. If you see one extra
   folder in between, for example S:\staffhub-new\staffhub\server.js, open
   that inner folder and work there.)

3. Copy your old ".env" file into this folder
   (or copy .env.example to a new file named ".env" and edit it).
4. Open a terminal IN THIS FOLDER and run:
       npm install
       npm run seed      (only the first time, or to reset test users)
       npm start
5. Open http://localhost:3000/login.html

To find every copy of server.js on your drive, run:
       dir /s /b S:\server.js
Use only ONE copy. Delete or rename the old ones so they do not confuse you.
