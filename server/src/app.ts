import express from "express";

const app = express();
app.get("/", (_req, res) => {
  console.log("ola");
  res.json("Hello World");
});
export default app;
