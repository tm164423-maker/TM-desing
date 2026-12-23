const express = require("express");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.send("Servidor TM DESIGN funcionando!");
});

app.get("/status", (req, res) => {
  res.json({
    status: "online",
    projeto: "TM DESIGN"
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("Servidor TM DESIGN iniciado!");
});
