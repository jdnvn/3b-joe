// Test if the proxy works differently now after reconnect
// Try a simple STS GetCallerIdentity with Authorization header

import { createHmac, createHash } from 'crypto';

const accessKey = process.env.AWS_ACCESS_KEY_ID!;
const secretKey = process.env.AWS_SECRET_ACCESS_KEY!;
const sessionToken = process.env.AWS_SESSION_TOKEN!;
const region = 'us-east-1';
const service = 'sts';
const host = `sts.${region}.amazonaws.com`;
const method = 'POST';
const body = 'Action=GetCallerIdentity&Version=2011-06-15';

const now = new Date();
const amzDate = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
const dateStamp = amzDate.substring(0, 8);

function sha256(data: string) { return createHash('sha256').update(data).digest('hex'); }
function hmac(key: Buffer | string, data: string) { return createHmac('sha256', key).update(data).digest(); }

const payloadHash = sha256(body);
const signedHeaders = 'content-type;host;x-amz-date;x-amz-security-token';
const canonicalHeaders = `content-type:application/x-www-form-urlencoded\nhost:${host}\nx-amz-date:${amzDate}\nx-amz-security-token:${sessionToken}\n`;
const canonicalRequest = `${method}\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${sha256(canonicalRequest)}`;

const kDate = hmac(`AWS4${secretKey}`, dateStamp);
const kRegion = hmac(kDate, region);
const kService = hmac(kRegion, service);
const kSigning = hmac(kService, 'aws4_request');
const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

const resp = await fetch(`https://${host}/`, {
  method,
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Host': host,
    'X-Amz-Date': amzDate,
    'X-Amz-Security-Token': sessionToken,
    'Authorization': authHeader,
  },
  body,
});

console.error('Status:', resp.status);
const text = await resp.text();
console.error('Body:', text.substring(0, 500));

if (resp.status === 200) {
  const match = text.match(/<Account>(\d+)<\/Account>/);
  console.log(match?.[1] || 'no account found');
} else {
  console.log('failed: ' + resp.status);
}
