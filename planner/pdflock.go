package planner

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/md5"
	"crypto/rc4"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/binary"
)

var lockFiller = []byte("\x28\xBF\x4E\x5E\x4E\x75\x8A\x41\x64\x00\x4E\x56\xFF\xFA\x01\x08\x2E\x2E\x00\xB6\xD0\x68\x3E\x80\x2F\x0C\xA9\xFE\x64\x53\x69\x7A")

type pdfLock struct {
	key         []byte
	block, long bool
	none        bool
}

func (f *pdfFile) unlock() error {
	var rules pdfDict
	var id []byte
	for at := len(f.data); at > 0; {
		at = bytes.LastIndex(f.data[:at], []byte("/Encrypt"))
		if at < 0 {
			return nil
		}
		lexer := pdfLexer{data: f.data, at: at + 8}
		if at+8 < len(f.data) && !blank(f.data[at+8]) && !mark(f.data[at+8]) {
			continue
		}
		value, _ := lexer.next(0)
		if rules = f.dict(value); rules["O"] != nil {
			break
		}
	}
	if rules["O"] == nil {
		return nil
	}
	if at := bytes.LastIndex(f.data, []byte("/ID")); at >= 0 {
		lexer := pdfLexer{data: f.data, at: at + 3}
		value, _ := lexer.next(0)
		if list, ok := value.([]any); ok && len(list) > 0 {
			id, _ = list[0].([]byte)
		}
	}
	if f.object(rules["Filter"]) != pdfName("Standard") {
		return errLocked
	}
	owner, _ := f.object(rules["O"]).([]byte)
	user, _ := f.object(rules["U"]).([]byte)
	edition, kind := int(f.float(rules["R"])), int(f.float(rules["V"]))
	lock := &pdfLock{}
	if kind >= 4 {
		name, _ := f.object(rules["StmF"]).(pdfName)
		switch f.object(f.dict(f.dict(rules["CF"])[name])["CFM"]) {
		case pdfName("AESV2"):
			lock.block = true
		case pdfName("AESV3"):
			lock.block, lock.long = true, true
		case pdfName("V2"):
		default:
			lock.none = true
		}
	}
	if edition >= 5 {
		secret, _ := f.object(rules["UE"]).([]byte)
		if len(user) < 48 || len(secret) < 32 {
			return errLocked
		}
		digest := func(salt []byte) []byte {
			if edition == 5 {
				sum := sha256.Sum256(salt)
				return sum[:]
			}
			return longDigest(salt)
		}
		if !bytes.Equal(digest(user[32:40]), user[:32]) {
			return errLocked
		}
		cipherBlock, err := aes.NewCipher(digest(user[40:48]))
		if err != nil {
			return errLocked
		}
		lock.key = make([]byte, 32)
		cipher.NewCBCDecrypter(cipherBlock, make([]byte, 16)).CryptBlocks(lock.key, secret[:32])
		f.lock = lock
		return nil
	}
	size := 5
	if bits := int(f.float(rules["Length"])); bits >= 40 && bits <= 128 {
		size = bits / 8
	}
	if kind == 4 {
		size = 16
	}
	if edition == 2 {
		size = 5
	}
	if len(owner) < 32 || len(user) < 16 {
		return errLocked
	}
	seed := append(append([]byte{}, lockFiller...), owner[:32]...)
	seed = binary.LittleEndian.AppendUint32(seed, uint32(int64(f.float(rules["P"]))))
	seed = append(seed, id...)
	if open, ok := f.object(rules["EncryptMetadata"]).(bool); edition >= 4 && ok && !open {
		seed = append(seed, 0xff, 0xff, 0xff, 0xff)
	}
	sum := md5.Sum(seed)
	if edition >= 3 {
		for range 50 {
			sum = md5.Sum(sum[:size])
		}
	}
	lock.key = append([]byte{}, sum[:size]...)
	if !lock.fits(edition, user, id) {
		return errLocked
	}
	f.lock = lock
	return nil
}

func (l *pdfLock) fits(edition int, user, id []byte) bool {
	turn := func(key, data []byte) []byte {
		out := make([]byte, len(data))
		if stream, err := rc4.NewCipher(key); err == nil {
			stream.XORKeyStream(out, data)
		}
		return out
	}
	if edition == 2 {
		return bytes.Equal(turn(l.key, lockFiller), user[:min(32, len(user))])
	}
	sum := md5.Sum(append(append([]byte{}, lockFiller...), id...))
	try := turn(l.key, sum[:])
	for n := 1; n < 20; n++ {
		key := make([]byte, len(l.key))
		for i := range key {
			key[i] = l.key[i] ^ byte(n)
		}
		try = turn(key, try)
	}
	return bytes.Equal(try, user[:16])
}

func (l *pdfLock) open(data []byte, id int) []byte {
	if l.none || id == 0 {
		return data
	}
	key := l.key
	if !l.long {
		seed := append(append([]byte{}, l.key...), byte(id), byte(id>>8), byte(id>>16), 0, 0)
		if l.block {
			seed = append(seed, "sAlT"...)
		}
		sum := md5.Sum(seed)
		key = append([]byte{}, sum[:min(16, len(l.key)+5)]...)
	}
	if !l.block {
		out := make([]byte, len(data))
		if stream, err := rc4.NewCipher(key); err == nil {
			stream.XORKeyStream(out, data)
		}
		return out
	}
	block, err := aes.NewCipher(key)
	if err != nil || len(data) < 32 {
		return nil
	}
	body := data[16 : len(data)-len(data)%16]
	out := make([]byte, len(body))
	cipher.NewCBCDecrypter(block, data[:16]).CryptBlocks(out, body)
	if extra := int(out[len(out)-1]); extra > 0 && extra <= 16 {
		out = out[:len(out)-extra]
	}
	return out
}

func longDigest(salt []byte) []byte {
	first := sha256.Sum256(salt)
	key := first[:]
	for n := 0; ; n++ {
		part := bytes.Repeat(key, 64)
		block, err := aes.NewCipher(key[:16])
		if err != nil {
			return nil
		}
		out := make([]byte, len(part))
		cipher.NewCBCEncrypter(block, key[16:32]).CryptBlocks(out, part)
		sum := 0
		for _, c := range out[:16] {
			sum += int(c)
		}
		switch sum % 3 {
		case 0:
			next := sha256.Sum256(out)
			key = next[:]
		case 1:
			next := sha512.Sum384(out)
			key = next[:]
		default:
			next := sha512.Sum512(out)
			key = next[:]
		}
		if n >= 63 && int(out[len(out)-1]) <= n-31 {
			return key[:32]
		}
	}
}
