const p1 = new Promise((resolve, reject) => {
  setTimeout(() => {
    console.log('p1 rejecting');
    reject(new Error('p1 error'));
  }, 1000);
});

const p2 = new Promise((resolve, reject) => {
  setTimeout(() => {
    console.log('p2 resolving');
    resolve('p2 success');
  }, 100);
});

Promise.race([p1, p2]).then(console.log).catch(console.error);

setTimeout(() => {
  console.log('Done');
}, 2000);
