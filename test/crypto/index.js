// Crypto suites, split by the object under test. The files share one process,
// so keep the order stable: helpers are loaded once and the fixtures live in
// crypto_case, cert_files, crl_files, req_files and bbs_files next to them.
run(__dirname + "/random_test.js");
run(__dirname + "/hash_test.js");
run(__dirname + "/key_test.js");
run(__dirname + "/sign_test.js");
run(__dirname + "/cipher_test.js");
run(__dirname + "/kdf_test.js");
run(__dirname + "/x509_test.js");
run(__dirname + "/ecdh_test.js");
run(__dirname + "/pqc_test.js");
run(__dirname + "/arguments_test.js");
run(__dirname + "/bbs_test.js");
run(__dirname + "/webcrypto_basic_test.js");
run(__dirname + "/webcrypto_digest_test.js");
run(__dirname + "/webcrypto_ecdsa_test.js");
run(__dirname + "/webcrypto_ed25519_test.js");
run(__dirname + "/webcrypto_x25519_test.js");
run(__dirname + "/webcrypto_ecdh_test.js");
run(__dirname + "/webcrypto_hmac_test.js");
run(__dirname + "/webcrypto_aes_test.js");
run(__dirname + "/webcrypto_rsa_test.js");
run(__dirname + "/webcrypto_kdf_test.js");
run(__dirname + "/webcrypto_pqc_test.js");
run(__dirname + "/webcrypto_pqc_aes_test.js");
run(__dirname + "/webcrypto_hybrid_kem_test.js");
run(__dirname + "/webcrypto_pqc_edge_test.js");
run(__dirname + "/webcrypto_parameters_test.js");
run(__dirname + "/webcrypto_algorithm_test.js");
run(__dirname + "/webcrypto_node_parity_test.js");
run(__dirname + "/webcrypto_import_export_test.js");
run(__dirname + "/webcrypto_edge_cases_test.js");
