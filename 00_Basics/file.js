const fs = require("fs");        // used to ieract with files

// fs.writeFileSync('./test.txt', 'Hey there');      // creates a file, synchronous call of calling a file in the current directory (./)
/*
fs.writeFile("./test.txt", "Hello world" , (err) => {});     // this is an asynchrounous file and it gives an error just in case there is an error in the file

// which to use when and which is better? *for later
*/

/*
const result = fs.readFileSync("./contacts.txt","utf-8");
console.log(result);       // this is also an asynchrounous function
*/

// now for readFile, we add an err on callback as it holds an exception in case of an error
/*
fs.readFile("./contact.txt", "utf-8", (err, result) => {
    if(err) {
        console.log("Error" , err);
    } else {
        console.log(result);
    }
});
*/

// doesnt return anything in case of asynchronous read file

// appending of files


fs.appendFileSync("./test.txt", new Date().getDate().toLocaleString());

// read and write removes the other data in the file if used plainly while append always add data to the the file in continuation to which as already already to it
// get date is used to get the date from the local storage of the device
// when you create a web server - this is very usefully for monitoring purpose

// to delete we use unlink
// fs.cpSync("./test.txt", "./copy.txt");     //creates a copy of the file
// fs.unlinkSync("./copt.txt");        // deletes the created file which is specified in the brackets
// console.log(fs.statSync("./test.txt"));   // to read the statistics of the specified file
// fs.mkdirSync('my-docs/a/b', {recursive: true});   //use to create directory along with subfiles as specified or required




// these file handling features are not possible in lain javascript but only in node js








// important points to remember for interviews

/* architecture of node js
blocking and non blocking */
