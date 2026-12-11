const express = require("express"); 
const cors = require("cors"); 
const path = require("path");
const loginRoutes = require("./routes/login_routes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "index.html"));
});

app.use("/frontend", express.static(path.join(__dirname, "..", "frontend")));
app.use("/login_routes", loginRoutes);



module.exports = app;