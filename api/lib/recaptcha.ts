/**
 * Verify Google reCAPTCHA v3 token
 */
export async function verifyRecaptcha(token: string): Promise<boolean> {
  // Clients send dev-token when no site key is configured
  if (token === 'dev-token' && process.env.NODE_ENV !== 'production') {
    return true;
  }

  if (!process.env.RECAPTCHA_SECRET_KEY) {
    console.warn('reCAPTCHA not configured. Allowing submission without verification.');
    return true;
  }

  try {
    const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: `secret=${encodeURIComponent(process.env.RECAPTCHA_SECRET_KEY)}&response=${encodeURIComponent(token)}`,
    });

    if (!response.ok) {
      console.error('reCAPTCHA API error:', response.status, response.statusText);
      return false;
    }

    const data = await response.json();

    // reCAPTCHA v3 returns a score from 0.0 to 1.0
    // 1.0 is very likely a human, 0.0 is very likely a bot
    // We'll accept scores >= 0.5
    const isValid = data.success === true && (data.score || 0) >= 0.5;
    
    if (!isValid) {
      console.warn('reCAPTCHA verification failed:', {
        success: data.success,
        score: data.score,
        'error-codes': data['error-codes'],
      });
    }
    
    return isValid;
  } catch (error) {
    console.error('Error verifying reCAPTCHA:', error);
    return false;
  }
}

