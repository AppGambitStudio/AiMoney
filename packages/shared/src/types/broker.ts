export interface ZerodhaStockHolding {
  tradingsymbol: string;
  exchange: string;
  instrument_token: number;
  isin: string;
  product: string;
  quantity: number;
  average_price: number;
  last_price: number;
  close_price: number;
  pnl: number;
  day_change: number;
  day_change_percentage: number;
}

export interface ZerodhaMfHolding {
  tradingsymbol: string;
  folio: string;
  fund: string;
  quantity: number;
  average_price: number;
  last_price: number;
  pnl: number;
}

export interface GrowwStockHolding {
  symbol: string;
  name: string;
  quantity: number;
  averagePrice: number;
  currentPrice: number;
  investedValue: number;
  currentValue: number;
  pnl: number;
  pnlPercentage: number;
}

export interface McpToolResult {
  content: Array<{
    type: string;
    text?: string;
  }>;
  isError?: boolean;
}
