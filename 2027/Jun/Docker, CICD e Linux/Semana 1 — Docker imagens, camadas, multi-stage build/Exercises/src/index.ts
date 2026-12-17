import express, { Request, Response } from "express";
const app = express();
const port = 3000;

const users = [{
  name : 'berg',
  age: 21
},
{
  name : 'ana',
  age: 18
},
]

app.get("/users", (req: Request, res: Response) => {
  return res.json(users);
});

app.get("/:name", (req: Request, res: Response) => {
  const { name } = req.params;
  res.send(`Olá ${name}`);
});




app.listen(port, () => {
  console.log(`App listening on port ${port}`);
});
