import requests
import json
from typing import List, Dict, Optional, Literal
import os
import time
from colorama import Fore, Back, Style, init

# URL del endpoint GraphQL
API_URL = "https://api.alcambio.app/graphql"

# El payload (cuerpo) de la solicitud en formato de diccionario de Python.
# requests se encargará de serializarlo a JSON automáticamente.
payload = {
    "operationName": "getCountryConversions",
    "variables": {
        "countryCode": "VE"
    },
    # La consulta GraphQL se mantiene como una cadena multi-línea
    "query": """
query getCountryConversions($countryCode: String!){
    getCountryConversions(payload: {countryCode: $countryCode}) {
        conversionRates {
            baseValue
            official
            type
        }
    }
}
"""
}


def get_price_bcv_oficial():
    """
    Realiza la solicitud POST a la API GraphQL y procesa la respuesta.
    """
    #print(f"Enviando solicitud POST a: {API_URL}")
    
    response = None
    base_value = None
    try:
        # Usamos requests.post. Pasar el diccionario a 'json=' es el equivalente
        # a establecer el cuerpo y el encabezado 'Content-Type: application/json'.
        response = requests.post(API_URL, json=payload)
        
        # Levanta una excepción para códigos de estado de error (4xx o 5xx)
        response.raise_for_status() 
        
        # Parseamos la respuesta JSON
        data = response.json()
        
        # Accedemos y mostramos el valor específico, igual que en el código JS.
        # data['data']['getCountryConversions']['conversionRates'][1]['baseValue']
        base_value = float(data['data']['getCountryConversions']['conversionRates'][1]['baseValue'])
        
        #print("\n--- Respuesta del Servidor ---")
        #print(f"Tipo de cambio 'baseValue' de la segunda entrada: {base_value}")

        # Opcional: Imprimir toda la data para inspección
        # print("\n--- Data Completa ---")
        # print(json.dumps(data, indent=4))

    except requests.exceptions.HTTPError as e:
        print(f"Error HTTP: {e}")
        if not response: return;
        print(f"Cuerpo de la respuesta (si está disponible): {response.text}")
    except requests.exceptions.RequestException as e:
        print(f"Error de conexión o de otro tipo: {e}")
    except KeyError as e:
        print(f"Error al parsear la respuesta: La clave {e} no se encontró. El formato de la respuesta puede haber cambiado.")
    except IndexError:
        print("Error al acceder a conversionRates[1]. La lista no tiene suficientes elementos.")
    
    return base_value 

def obtener_precios_binance_p2p(
    asset: str = "USDT",
    fiat: str = "VES",
    trade_type: Literal["BUY", "SELL"] = "BUY",  # Opciones: "BUY" o "SELL"
    rows: int = 20,
    payTypes : List[str] = ["PagoMovil"],
    monto_maximo: Optional[int] = None
) -> Optional[List[Dict]]:
    """
    Extrae una lista de precios y ofertas del mercado P2P de Binance.

    Args:
        asset: La criptomoneda que se está comerciando (ej. "USDT", "BTC").
        fiat: La moneda local (ej. "VES" para Bolívares Soberanos).
        trade_type: Tipo de operación ("BUY" para comprar cripto/vender VES,
                    "SELL" para vender cripto/comprar VES).
        rows: Número de resultados a obtener por página (máximo 100).

    Returns:
        Una lista de diccionarios con los detalles de las ofertas, o None en caso de error.
    """
    url = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search"
    
    # Parámetros a enviar en la solicitud POST
    payload = {
        "asset": asset,
        "fiat": fiat,
        "tradeType": trade_type,
        "page": 1,
        "rows": rows,
        "payTypes": payTypes,
        "publisherType": 'merchant', #None,
        "merchantCheck": False, # 'True' para ver solo comerciantes verificados
    }
    # Agregamos el filtro de monto máximo si se proporciona
    if monto_maximo is not None:
        payload["transAmount"] = str(monto_maximo)
    
    # Encabezados para simular una solicitud de navegador
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
    }
    
    try:
        # Realizar la solicitud POST
        response = requests.post(url, headers=headers, json=payload, timeout=10)
        response.raise_for_status() # Lanza un error para códigos de estado HTTP 4xx/5xx
        
        # Parsear la respuesta JSON
        data = response.json()
        
        # Verificar si la respuesta fue exitosa y contiene datos
        if data and data.get("code") == "000000" and data.get("data"):
            return data["data"]
        else:
            print(f"Error en la respuesta de Binance P2P: {data.get('message', 'Mensaje no disponible')}")
            return None
            
    except requests.exceptions.RequestException as e:
        print(f"Error de solicitud HTTP: {e}")
        return None
    except json.JSONDecodeError:
        print("Error al decodificar la respuesta JSON.")
        return None

def bucle():
    while True:
        display()

def display():
    monto_maximo = 4000
    priceBCV = get_price_bcv_oficial()
    listaVenta = obtener_precios_binance_p2p(trade_type="SELL", monto_maximo=monto_maximo)
    listaCompra = obtener_precios_binance_p2p(trade_type="BUY", monto_maximo=monto_maximo)
    if not listaVenta or not listaCompra or not priceBCV: 
        print('No se pudo obtener el precio en binance P2P o en el BCV')
        return False;
    
    
    preciosVentaUSDT = [float(obj["adv"]['price']) for obj in listaVenta]
    maximoVenta = max(*preciosVentaUSDT)
    mediaVenta = sum(preciosVentaUSDT) / len(preciosVentaUSDT)
    minimoVenta = min(*preciosVentaUSDT)
    
    preciosCompraUSDT = [float(obj["adv"]['price']) for obj in listaCompra]
    maximoCompra = max(*preciosCompraUSDT)
    mediaCompra = sum(preciosCompraUSDT) / len(preciosCompraUSDT)
    minimoCompra = min(*preciosCompraUSDT)
    
    
    os.system("cls")
    print("PRECIO DEL BCV OFICIAL : ", priceBCV)
    print('='*80)
    print("Metodo de pago : PagoMovil")
    print("Monto maximo   : ", Fore.LIGHTCYAN_EX + str(monto_maximo), sep="")
    #print("Operacion      : SELL / VENTA")
    print()
    section = "SELL / VENTA"
    print('==| ', Fore.RED + section ,' |'+ '='*(80 - len(section) - 6), sep='')
    print(Fore.LIGHTRED_EX + "PRECIO MAS ALTO : " + str(maximoVenta))
    print("PRECIO PROMEDIO : " + str(mediaVenta))
    print("PRECIO MAS BAJO : " + str(minimoVenta))
    print('- '*40)
    print(Fore.LIGHTRED_EX + 'RAZON DE VENTA (maximo) : ' + str(maximoVenta / priceBCV))
    print('RAZON DE VENTA (media)  : ' + str(mediaVenta / priceBCV))
    print('RAZON DE VENTA (minimo) : ' + str(minimoVenta / priceBCV))
    print()
    section = "BUY / COMPRA"
    print('==| ', Fore.GREEN + section ,' |'+ '='*(80 - len(section) - 6), sep='')
    print("PRECIO MAS ALTO : " + str(maximoCompra))
    print("PRECIO PROMEDIO : " + str(mediaCompra))
    print(Fore.LIGHTGREEN_EX + "PRECIO MAS BAJO : " + str(minimoCompra))
    print('- '*40)
    print('RAZON DE VENTA (maximo) : ' + str(maximoCompra / priceBCV))
    print('RAZON DE VENTA (media)  : ' + str(mediaCompra / priceBCV))
    print(Fore.LIGHTGREEN_EX + 'RAZON DE VENTA (minimo) : ' + str(minimoCompra / priceBCV))
    time.sleep(10)
    return True;

if __name__ == "__main__":
    init(autoreset=True)
    bucle()
    