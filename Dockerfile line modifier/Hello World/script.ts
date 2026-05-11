const response = await fetch("https://httpbin.org/get");
const data = await response.json();
console.log(JSON.stringify(data, null, 2));
