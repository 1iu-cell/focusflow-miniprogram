const { createDatabase } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT || 3000);
const db = createDatabase(process.env.DB_PATH);
const server = createApp(db);

server.listen(PORT, () => {
  console.log(`FocusFlow server running at http://localhost:${PORT}`);
});
