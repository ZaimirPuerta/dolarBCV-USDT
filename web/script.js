// script.js

const API_URL_BCV = "https://api.alcambio.app/graphql";
const API_URL_BINANCE = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search";
const montoMaximo = 4000;
const SECONDS = 15;
const errorMessageElement = document.getElementById('error-message');

const payloadBcv = {
    operationName: "getCountryConversions",
    variables: { countryCode: "VE" },
    query: `query getCountryConversions($countryCode: String!) {
        getCountryConversions(payload: {countryCode: $countryCode}) {
            conversionRates {
                baseValue
                official
                type
            }
        }
    }`
};

const getBcvPrice = async () => {
    try {
        const response = await fetch(API_URL_BCV, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payloadBcv)
        });
        if (!response.ok) throw new Error(`Error en la API de BCV: ${response.statusText}`);
        const data = await response.json();
        const rate = data?.data?.getCountryConversions?.conversionRates?.[1]?.baseValue;
        if (!rate) throw new Error('Formato de respuesta de BCV inesperado.');
        return parseFloat(rate);
    } catch (error) {
        console.error("Error fetching BCV price:", error);
        throw error; // Re-throw to be caught by the main update function
    }
};

const getBinanceP2PPrices = async (tradeType, montoMaximo) => {
    const payloadBinance = {
        asset: "USDT",
        fiat: "VES",
        tradeType: tradeType,
        page: 1,
        rows: 20,
        payTypes: ["PagoMovil"],
        publisherType: 'merchant',
        merchantCheck: false,
        transAmount: montoMaximo.toString()
    };

    try {
        const response = await fetch(API_URL_BINANCE, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payloadBinance)
        });
        if (!response.ok) throw new Error(`Error en la API de Binance: ${response.statusText}`);
        const data = await response.json();
        if (data.code !== "000000" || !data.data) {
            // NOTE: This error might be due to Binance API's CORS policy blocking browser requests.
            // If this API call consistently fails from the browser, a small backend (proxy) would be needed to bypass this limitation.
            throw new Error(`Binance API respondió con un error: ${data.message || 'Error desconocido'}. Esto puede ser un problema de CORS.`);
        }
        return data.data;
    } catch (error) {
        console.error(`Error fetching Binance ${tradeType} prices:`, error);
        throw error; // Re-throw to be caught by the main update function
    }
};

const getBinanceP2PMethods = async () => {
    const payloadBinance = {
        asset: "USDT",
        fiat: "VES",
        tradeType: "SELL",
        page: 1,
        rows: 20,
        payTypes: [],
        publisherType: 'merchant',
        merchantCheck: false,
        transAmount: montoMaximo.toString()
    };
    try {
        const response1 = await fetch(API_URL_BINANCE, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payloadBinance)
        });

        payloadBinance.page = 2;
        const response2 = await fetch(API_URL_BINANCE, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payloadBinance)
        });

        payloadBinance.page = 3;
        const response3 = await fetch(API_URL_BINANCE, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payloadBinance)
        });

        if (!response1.ok) throw new Error(`Error en la API de Binance: ${response1.statusText}`);
        if (!response2.ok) throw new Error(`Error en la API de Binance: ${response2.statusText}`);
        if (!response3.ok) throw new Error(`Error en la API de Binance: ${response3.statusText}`);
        const data1 = await response1.json();
        const data2 = await response2.json();
        const data3 = await response3.json();
        if (data1.code !== "000000" || !data1.data) {
            // NOTE: This error might be due to Binance API's CORS policy blocking browser requests.
            // If this API call consistently fails from the browser, a small backend (proxy) would be needed to bypass this limitation.
            throw new Error(`Binance API respondió con un error: ${data1.message || 'Error desconocido'}. Esto puede ser un problema de CORS.`);
        }

        const methods = new Set()

        Array(...data1.data).map((val)=>{
            return val.adv.tradeMethods.map((method)=>{
                return method.tradeMethodName
            })
        }).map(a=> methods.add(a[0]) )

        Array(...data2.data).map((val)=>{
            return val.adv.tradeMethods.map((method)=>{
                return method.tradeMethodName
            })
        }).map(a=> methods.add(a[0]) )

        Array(...data3.data).map((val)=>{
            return val.adv.tradeMethods.map((method)=>{
                return method.tradeMethodName
            })
        }).map(a=> methods.add(a[0]) )

        return methods;
    } catch (error) {
        console.error('Error fetching Binance Methods', error.message);
        // throw error; // Re-throw to be caught by the main update function
    }
}

const updateUI = (elementId, value, format = (v) => v) => {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = format(value);
    }
};

const main = async () => {
    updateUI('max-amount', montoMaximo);

    

    try {
        const [priceBCV, listaVenta, listaCompra] = await Promise.all([
            getBcvPrice(),
            getBinanceP2PPrices("SELL", montoMaximo),
            getBinanceP2PPrices("BUY", montoMaximo)
        ]);

        errorMessageElement.style.display = 'none';

        // Update BCV Price
        updateUI('bcv-price', priceBCV, v => v.toFixed(2));

        // Process and display SELL data
        const preciosVentaUSDT = listaVenta.map(obj => parseFloat(obj.adv.price));
        const maximoVenta = Math.max(...preciosVentaUSDT);
        const mediaVenta = preciosVentaUSDT.reduce((a, b) => a + b, 0) / preciosVentaUSDT.length;
        const minimoVenta = Math.min(...preciosVentaUSDT);

        updateUI('sell-max', maximoVenta, v => v.toFixed(2));
        updateUI('sell-avg', mediaVenta, v => v.toFixed(2));
        updateUI('sell-min', minimoVenta, v => v.toFixed(2));
        updateUI('sell-ratio-max', maximoVenta / priceBCV, v => v.toFixed(4));
        updateUI('sell-ratio-avg', mediaVenta / priceBCV, v => v.toFixed(4));
        updateUI('sell-ratio-min', minimoVenta / priceBCV, v => v.toFixed(4));

        // Process and display BUY data
        const preciosCompraUSDT = listaCompra.map(obj => parseFloat(obj.adv.price));
        const maximoCompra = Math.max(...preciosCompraUSDT);
        const mediaCompra = preciosCompraUSDT.reduce((a, b) => a + b, 0) / preciosCompraUSDT.length;
        const minimoCompra = Math.min(...preciosCompraUSDT);

        updateUI('buy-max', maximoCompra, v => v.toFixed(2));
        updateUI('buy-avg', mediaCompra, v => v.toFixed(2));
        updateUI('buy-min', minimoCompra, v => v.toFixed(2));
        updateUI('buy-ratio-max', maximoCompra / priceBCV, v => v.toFixed(4));
        updateUI('buy-ratio-avg', mediaCompra / priceBCV, v => v.toFixed(4));
        updateUI('buy-ratio-min', minimoCompra / priceBCV, v => v.toFixed(4));

    } catch (error) {
        console.error("Failed to update data:", error);
        errorMessageElement.textContent = `Error al actualizar los datos: ${error.message}`;
        errorMessageElement.style.display = 'block';
    }
};

const startCountdown = () => {
    const countdownElement = document.getElementById('countdown');
    let timeLeft = SECONDS;
    const timer = setInterval(() => {
        timeLeft--;
        if (timeLeft <= 0) {
            timeLeft = 10;
            main();
        }
        countdownElement.textContent = timeLeft;
    }, 1000);
};

document.addEventListener('DOMContentLoaded', () => {
    main(); // Initial load
    // getBinanceP2PMethods()
    startCountdown();
});
