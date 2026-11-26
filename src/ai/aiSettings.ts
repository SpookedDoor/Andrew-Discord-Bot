// Change to a different URL if not using Gemini, examples are shown below
// https://api.mistral.ai/v1
// https://openrouter.ai/api/v1
// http://localhost:5001/v1 - koboldcpp
// http://localhost:11434/v1 - ollama
// https://generativelanguage.googleapis.com/v1beta/openai/
// https://integrate.api.nvidia.com/v1
const baseURL = "https://integrate.api.nvidia.com/v1";

// If using a different online AI service, change this to your API key stored in ".env"
// Examples: process.env.GEMINI_API_KEY, process.env.MISTRAL_API_KEY
// If using local AI, change this to "0", although it doesn't really matter and you can leave it as-is
const apiKey = process.env.NVIDIA_API_KEY as string;

// If using koboldcpp, change ALL of these to "koboldcpp"
// For vision to work locally, download the correct mmproj from https://huggingface.co/koboldcpp/mmproj/tree/main
// Example: If you are using a model based on Llama3, download the one that says Llama3, then you would insert it into Loaded Files > Vision mmproj
export const gptModel = "nvidia/nemotron-3.5-lightning-30b-a3b";
export const gptimageModel = "nvidia/nemotron-3.5-super-vl-120b-a12b";

import OpenAI from "openai";
export const openai = new OpenAI({ baseURL, apiKey });
