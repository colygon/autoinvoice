import { GoogleGenAI, Type } from "@google/genai";

const TIMEOUT_MS = 45000; // 45 seconds timeout
const MAX_RETRIES = 5; // Increased retries

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API_KEY environment variable is missing.");
  }
  return new GoogleGenAI({ apiKey });
};

// Helper to convert file to base64
const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove data url prefix (e.g. "data:image/jpeg;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function retryWithBackoff<T>(fn: () => Promise<T>, retries = MAX_RETRIES): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    // Retry on 429 (Too Many Requests) or 503 (Service Unavailable)
    if (retries > 0 && (error?.message?.includes('429') || error?.message?.includes('503'))) {
      // Exponential backoff: 2s, 4s, 8s, 16s, 32s
      const waitTime = Math.pow(2, MAX_RETRIES - retries + 1) * 1000 + (Math.random() * 1000);
      console.warn(`API Error ${error.message}. Retrying in ${Math.round(waitTime)}ms...`);
      await delay(waitTime);
      return retryWithBackoff(fn, retries - 1);
    }
    throw error;
  }
}

export const extractReceiptData = async (file: File) => {
  const ai = getAiClient();
  const base64Data = await fileToGenerativePart(file);

  const schema = {
    type: Type.OBJECT,
    properties: {
      merchant: { type: Type.STRING, description: "Name of the merchant or business" },
      date: { type: Type.STRING, description: "Date of transaction. CRITICAL: Use strictly 'YYYY-MM-DD' format (e.g. 2024-03-25). Do NOT use ISO format with time. Do NOT use words like 'Friday'. If date is unknown or cannot be parsed to YYYY-MM-DD, return an empty string." },
      total: { type: Type.NUMBER, description: "Total amount paid" },
      currency: { type: Type.STRING, description: "Currency code (e.g., USD, EUR, GBP)" },
      category: { type: Type.STRING, description: "Category of the expense (e.g., Food, Transport, Office Supplies)" },
    },
    required: ["merchant", "total"],
  };

  const callApi = async () => {
    // Using Flash Lite for better cost/quota efficiency on bulk tasks
    const responsePromise = ai.models.generateContent({
      model: 'gemini-flash-lite-latest', 
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: file.type,
              data: base64Data,
            },
          },
          {
            text: "Extract the merchant name, date, total amount, currency, and a likely category from this receipt. CRITICAL: The date MUST be in 'YYYY-MM-DD' format. If the total is ambiguous, choose the largest final amount. Return in JSON format.",
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.1,
      },
    });

    // Race against timeout
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Request timed out")), TIMEOUT_MS)
    );

    const response = await Promise.race([responsePromise, timeoutPromise]) as any;

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    
    return JSON.parse(text);
  };

  try {
    return await retryWithBackoff(callApi);
  } catch (error) {
    console.error("Error extracting receipt data:", error);
    throw error;
  }
};