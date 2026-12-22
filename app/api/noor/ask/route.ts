import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { matchScholarlyFallback } from '@/lib/noor-logic';
import type { ScholarlyResponse, SearchCategory } from '@/lib/noor-data';

const VALID_CATEGORIES: SearchCategory[] = ['Coran', 'Hadiths', 'Sîra'];

export async function POST(req: NextRequest) {
  let query = '';
  let category: SearchCategory = 'Coran';

  try {
    const body = (await req.json()) as { query?: unknown; category?: unknown };
    query = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    if (
      typeof body.category === 'string' &&
      VALID_CATEGORIES.includes(body.category as SearchCategory)
    ) {
      category = body.category as SearchCategory;
    }
  } catch {
    return NextResponse.json(
      { error: 'Requête JSON invalide.' },
      { status: 400 }
    );
  }

  if (!query) {
    return NextResponse.json(
      { error: 'Veuillez poser une question.' },
      { status: 400 }
    );
  }

  const fallback = matchScholarlyFallback(query, category);
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return NextResponse.json(fallback, { status: 200 });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 2800);
    });

    const geminiPromise = ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Catégorie: ${category}\nQuestion de l'utilisateur: ${query}`,
      config: {
        systemInstruction:
          "Tu es Noor AI, un compagnon érudit, lumineux et bienveillant sur le Coran, les Hadiths authentiques et la Sîra. Réponds en français clair, poétique et concis (2 à 3 phrases maximum pour l'explication), avec un court verset ou hadith authentique en arabe parfaitement orthographié avec voyelles (harakât), un titre court et 2 pistes de suivi concises.",
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            reference: { type: Type.STRING },
            arabic: { type: Type.STRING },
            explanation: { type: Type.STRING },
            followUps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  query: { type: Type.STRING },
                },
                required: ['title', 'subtitle', 'query'],
              },
            },
          },
          required: ['title', 'reference', 'arabic', 'explanation', 'followUps'],
        },
      },
    });

    const result = await Promise.race([geminiPromise, timeoutPromise]);

    if (!result || !result.text) {
      return NextResponse.json(fallback, { status: 200 });
    }

    const parsed = JSON.parse(result.text.trim()) as Partial<ScholarlyResponse>;
    if (
      !parsed.title ||
      !parsed.arabic ||
      !parsed.explanation ||
      !Array.isArray(parsed.followUps) ||
      parsed.followUps.length < 2
    ) {
      return NextResponse.json(fallback, { status: 200 });
    }

    const responsePayload: ScholarlyResponse = {
      id: `ai-${Date.now()}`,
      title: parsed.title,
      reference: parsed.reference || `${category} • Noor AI`,
      arabic: parsed.arabic,
      explanation: parsed.explanation,
      followUps: [parsed.followUps[0], parsed.followUps[1]],
      source: 'gemini',
    };

    return NextResponse.json(responsePayload, { status: 200 });
  } catch {
    return NextResponse.json(fallback, { status: 200 });
  }
}
