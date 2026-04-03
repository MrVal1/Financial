const YF = require('yahoo-finance2').default;
const yf = new YF();
async function run() {
    const period1Str = new Date('2023-01-01').toISOString().split('T')[0];
    const chartData = await yf.chart('CW8.PA', { period1: period1Str, interval: '1mo' });
    console.log(chartData.quotes[0]);
}
run().catch(console.error);
