// this one is made using yt video so is a practice file not main server



const http = require("http");                 // create server
const myServer = http.createServer((req, res) => {
    // console.log(req);    // this is for trial
    const log = '${Date.now()}: ${req.url}New Req Recieved\n'          // request recieved
    fs.appendFile('log.txt', log, (err, data) =>{              // asynchrounous function called
        switch (req.url){
            case "/":
                res.end("HomePage");        //page 
                break;
            case "/about":
                res.end("I am Mahira khan");         // about section
                break;
            default:
        }
    })
    res.end("Hello from server");
});           // if any change is made - refreshing page wont change anything, the server needs to be restarted for the change

myServer.listen(8000, () => console.log("server started"));            // event listener


