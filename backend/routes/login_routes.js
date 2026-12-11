const express = require("express");
const router =  express.Router();

router.get("/index", (req, res) => {
  res.send("Login route is working");
});


module.exports = router;