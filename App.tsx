import React, { useState, useEffect } from 'react';
import {
  SafeAreaView, StyleSheet, Text, View, TouchableOpacity,
  TextInput, Alert, FlatList, ActivityIndicator, ScrollView, Modal
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';

export default function App() {
  // --- ESTADOS GERAIS ---
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [lojaId, setLojaId] = useState(null);
  const [buscandoLoja, setBuscandoLoja] = useState(false);
  
  // Inputs
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [inputLoja, setInputLoja] = useState('');
  const [criandoConta, setCriandoConta] = useState(false);

  // --- SISTEMA ---
  const [tela, setTela] = useState('mesas'); 
  const [loading, setLoading] = useState(false);
  
  const [mesas, setMesas] = useState([]); 
  const [mesaIdSelecionado, setMesaIdSelecionado] = useState(null); 
  const [nomeClienteMesa, setNomeClienteMesa] = useState('');
  const [incluirDezPorcento, setIncluirDezPorcento] = useState(true); 

  const [produtos, setProdutos] = useState([]);
  const [vendas, setVendas] = useState([]); 
  
  // Admin
  const [novoNome, setNovoNome] = useState('');
  const [novoPreco, setNovoPreco] = useState('');
  const [categoriaCadastro, setCategoriaCadastro] = useState('lanches');
  const [categoriaFiltro, setCategoriaFiltro] = useState('todos');

  // Qtd
  const [modalQtdVisivel, setModalQtdVisivel] = useState(false);
  const [produtoParaLancar, setProdutoParaLancar] = useState(null);
  const [quantidadeNumero, setQuantidadeNumero] = useState(1);

  const CATEGORIAS = [
    { id: 'lanches', label: '🍔 Lanches' },
    { id: 'bebidas', label: '🥤 Bebidas' },
    { id: 'porcoes', label: '🍟 Porções' },
    { id: 'outros', label: '⚡ Outros' },
  ];

  const mesaEmFoco = mesas.find(m => m.key === mesaIdSelecionado);

  const getIcone = (nome) => {
    const n = nome.toLowerCase();
    if (n.includes('coca') || n.includes('refri') || n.includes('lata') || n.includes('suco')) return '🥤';
    if (n.includes('cerveja') || n.includes('beer') || n.includes('chopp') || n.includes('long')) return '🍺';
    if (n.includes('agua') || n.includes('água')) return '💧';
    if (n.includes('x-') || n.includes('burger') || n.includes('hamburguer')) return '🍔';
    if (n.includes('frita') || n.includes('batata') || n.includes('porcao')) return '🍟';
    if (n.includes('pizza')) return '🍕';
    if (n.includes('doce') || n.includes('sobremesa')) return '🍰';
    return '🍽️';
  };

  // --- 1. AUTH ---
  useEffect(() => {
    const subscriber = auth().onAuthStateChanged(u => {
      setUser(u);
      if (!u) setLojaId(null);
      if (initializing) setInitializing(false);
    });
    return subscriber;
  }, []);

  // --- 2. LOJA ---
  useEffect(() => {
    if (!user) return;
    setBuscandoLoja(true);
    const unsub = firestore().collection('usuarios').doc(user.uid).onSnapshot(doc => {
      setBuscandoLoja(false);
      if (doc.exists && doc.data().lojaId) setLojaId(doc.data().lojaId);
      else setLojaId(null);
    });
    return () => unsub();
  }, [user]);

  // --- 3. DADOS ---
  useEffect(() => {
    if (!lojaId) return;

    const unsubProd = firestore().collection('restaurantes').doc(lojaId).collection('produtos')
      .onSnapshot(q => { const l=[]; q.forEach(d=>l.push({...d.data(), key:d.id})); setProdutos(l); });

    const unsubMesas = firestore().collection('restaurantes').doc(lojaId).collection('mesas')
      .orderBy('numero', 'asc')
      .onSnapshot(q => { const l=[]; q.forEach(d=>l.push({...d.data(), key:d.id})); setMesas(l); });

    const unsubVendas = firestore().collection('restaurantes').doc(lojaId).collection('vendas')
      .limit(50) 
      .onSnapshot(q => { 
        const l=[]; 
        q.forEach(d => l.push({ ...d.data(), key: d.id })); 
        l.sort((a, b) => (b.data?.seconds || 0) - (a.data?.seconds || 0));
        setVendas(l); 
      });

    return () => { unsubProd(); unsubMesas(); unsubVendas(); };
  }, [lojaId]);

  // --- FUNÇÕES ---
  const entrarNaLoja = async () => {
    if (!inputLoja) return;
    await firestore().collection('usuarios').doc(user.uid).set({ email: user.email, lojaId: inputLoja.toLowerCase().trim() });
  };

  const adicionarNovaMesa = async () => {
    setLoading(true);
    try {
      const maiorNumero = mesas.reduce((max, mesa) => (mesa.numero > max ? mesa.numero : max), 0);
      const proximoNumero = maiorNumero + 1;
      await firestore().collection('restaurantes').doc(lojaId).collection('mesas').doc(`mesa_${proximoNumero}`).set({
        numero: proximoNumero, status: 'livre', total: 0, itens: [], cliente: ''
      });
      Alert.alert('Sucesso', `Mesa ${proximoNumero} criada!`);
    } catch (e) { Alert.alert('Erro', 'Erro ao criar mesa.'); }
    setLoading(false);
  };

  const selecionarMesa = (mesa) => {
    setMesaIdSelecionado(mesa.key);
    setNomeClienteMesa(mesa.cliente || '');
    setIncluirDezPorcento(true);
    setTela('detalheMesa');
  };

  const abrirMesaComNome = async () => {
    if (!nomeClienteMesa) return Alert.alert('Atenção', 'Digite o nome do cliente.');
    await firestore().collection('restaurantes').doc(lojaId).collection('mesas').doc(mesaIdSelecionado).update({
      status: 'ocupada', cliente: nomeClienteMesa, total: 0, itens: []
    });
  };

  const adicionarNaMesa = async (produto, quantidade) => {
    if (!mesaEmFoco) return;
    
    const novosItens = [];
    let valorTotalAdicionar = 0;
    for (let i = 0; i < quantidade; i++) {
        novosItens.push({ nome: produto.nome, preco: produto.preco });
        valorTotalAdicionar += produto.preco;
    }

    const mesaRef = firestore().collection('restaurantes').doc(lojaId).collection('mesas').doc(mesaEmFoco.key);
    const itensAtuais = mesaEmFoco.itens || [];
    const novoTotal = (mesaEmFoco.total || 0) + valorTotalAdicionar;

    await mesaRef.update({ itens: [...itensAtuais, ...novosItens], total: novoTotal });
    setModalQtdVisivel(false);
    setQuantidadeNumero(1);
    setTela('detalheMesa');
  };

  // --- MODAL ---
  const abrirModalQuantidade = (produto) => {
    setProdutoParaLancar(produto);
    setQuantidadeNumero(1);
    setModalQtdVisivel(true);
  };
  const alterarQuantidade = (valor) => {
    const novaQtd = quantidadeNumero + valor;
    if (novaQtd >= 1) setQuantidadeNumero(novaQtd);
  };
  const confirmarLancamento = () => {
    adicionarNaMesa(produtoParaLancar, quantidadeNumero);
  };

  // --- REMOVER ITEM ---
  const removerItemDaMesa = async (nomeItem) => {
    const indexParaRemover = mesaEmFoco.itens.findIndex(i => i.nome === nomeItem);
    if (indexParaRemover === -1) return; 

    const item = mesaEmFoco.itens[indexParaRemover];

    Alert.alert('Remover', `Tirar 1 unidade de ${item.nome}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'TIRAR 1', style: 'destructive', onPress: async () => {
          const novaLista = [...mesaEmFoco.itens];
          novaLista.splice(indexParaRemover, 1); 
          const novoTotal = (mesaEmFoco.total || 0) - item.preco;
          await firestore().collection('restaurantes').doc(lojaId).collection('mesas').doc(mesaEmFoco.key).update({
            itens: novaLista, total: novoTotal < 0 ? 0 : novoTotal
          });
      }}
    ]);
  };

  const fecharContaMesa = async () => {
    if (!mesaEmFoco) return;
    const subtotal = mesaEmFoco.total || 0;
    const valor10 = incluirDezPorcento ? (subtotal * 0.10) : 0;
    const totalFinal = subtotal + valor10;

    Alert.alert('Fechar Conta', `Total: R$ ${totalFinal.toFixed(2)}`, [
      { text: 'Cancelar', style: 'cancel'},
      { text: 'CONFIRMAR', onPress: async () => {
          setLoading(true);
          await firestore().collection('restaurantes').doc(lojaId).collection('vendas').add({
            mesa: mesaEmFoco.numero,
            cliente: mesaEmFoco.cliente,
            subtotal: subtotal,
            gorjeta: valor10,
            valor: totalFinal,
            vendedor: user.email,
            data: firestore.FieldValue.serverTimestamp(),
          });
          await firestore().collection('restaurantes').doc(lojaId).collection('mesas').doc(mesaEmFoco.key).update({
            status: 'livre', itens: [], total: 0, cliente: ''
          });
          setLoading(false);
          setTela('mesas');
          Alert.alert('Sucesso', 'Conta fechada!');
      }}
    ]);
  };

  const cadastrarProduto = async () => {
    if (!novoNome || !novoPreco) return;
    await firestore().collection('restaurantes').doc(lojaId).collection('produtos').add({
      nome: novoNome, preco: parseFloat(novoPreco.replace(',', '.')), categoria: categoriaCadastro
    });
    setNovoNome(''); setNovoPreco(''); Alert.alert('Salvo!');
  };

  const produtosFiltrados = produtos.filter(i => categoriaFiltro === 'todos' ? true : i.categoria === categoriaFiltro);

  // --- AGRUPADOR VISUAL ---
  const agruparItens = (listaItens) => {
    if (!listaItens) return [];
    const agrupados = [];
    listaItens.forEach(item => {
        const index = agrupados.findIndex(g => g.nome === item.nome);
        if (index > -1) {
            agrupados[index].qtd += 1;
            agrupados[index].total += item.preco;
        } else {
            agrupados.push({
                nome: item.nome,
                precoUnitario: item.preco,
                qtd: 1,
                total: item.preco
            });
        }
    });
    return agrupados;
  };

  // --- RENDERIZAÇÃO ---
  if (initializing || buscandoLoja) return <ActivityIndicator size="large" style={{flex:1, alignSelf:'center'}} color="#000" />;

  if (!user) return (
    <SafeAreaView style={styles.loginContainer}>
      <Text style={styles.logoText}>Brocou System 🍔</Text>
      <TextInput style={styles.input} placeholder="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none"/>
      <TextInput style={styles.input} placeholder="Senha" value={senha} onChangeText={setSenha} secureTextEntry/>
      <TouchableOpacity style={styles.buttonMain} onPress={() => { criandoConta ? auth().createUserWithEmailAndPassword(email, senha) : auth().signInWithEmailAndPassword(email, senha) }}>
        <Text style={styles.btnText}>{criandoConta ? 'CADASTRAR' : 'ENTRAR'}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={()=>setCriandoConta(!criandoConta)}><Text style={styles.link}>{criandoConta ? 'Voltar' : 'Criar Conta'}</Text></TouchableOpacity>
    </SafeAreaView>
  );

  if (!lojaId) return (
    <SafeAreaView style={styles.loginContainer}>
      <Text style={styles.logoText}>Configurar Loja</Text>
      <TextInput style={styles.input} placeholder="Ex: bar-do-ze" value={inputLoja} onChangeText={setInputLoja} autoCapitalize="none"/>
      <TouchableOpacity style={styles.buttonMain} onPress={entrarNaLoja}><Text style={styles.btnText}>ACESSAR</Text></TouchableOpacity>
      <TouchableOpacity onPress={()=>auth().signOut()}><Text style={{marginTop:20, color:'red', textAlign:'center'}}>Sair</Text></TouchableOpacity>
    </SafeAreaView>
  );

  // --- MODAL ---
  const renderModalQuantidade = () => (
    <Modal animationType="fade" transparent={true} visible={modalQtdVisivel} onRequestClose={() => setModalQtdVisivel(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalView}>
          <Text style={styles.modalTitle}>{produtoParaLancar?.nome}</Text>
          <Text style={{fontSize: 12, color: '#666', marginBottom: 20}}>Selecione a quantidade</Text>
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 20}}>
            <TouchableOpacity onPress={() => alterarQuantidade(-1)} style={styles.btnQtd}><Text style={styles.txtBtnQtd}>-</Text></TouchableOpacity>
            <Text style={{fontSize: 40, fontWeight: 'bold', marginHorizontal: 20}}>{quantidadeNumero}</Text>
            <TouchableOpacity onPress={() => alterarQuantidade(1)} style={styles.btnQtd}><Text style={styles.txtBtnQtd}>+</Text></TouchableOpacity>
          </View>
          <View style={{flexDirection: 'row', gap: 10, marginBottom: 20}}>
            <TouchableOpacity onPress={() => alterarQuantidade(5)} style={styles.btnAtalho}><Text>+5</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => alterarQuantidade(10)} style={styles.btnAtalho}><Text>+10</Text></TouchableOpacity>
          </View>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', width: '100%'}}>
             <TouchableOpacity style={[styles.buttonMain, {backgroundColor: '#CCC', flex: 1, marginRight: 10}]} onPress={() => setModalQtdVisivel(false)}><Text style={styles.btnText}>Cancelar</Text></TouchableOpacity>
             <TouchableOpacity style={[styles.buttonMain, {backgroundColor: '#27ae60', flex: 1}]} onPress={confirmarLancamento}><Text style={styles.btnText}>LANÇAR</Text></TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // --- TELA: MESAS ---
  if (tela === 'mesas') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={()=>auth().signOut()}><Text style={{color:'red'}}>Sair</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>Mesas</Text>
          <View style={{flexDirection: 'row', gap: 15}}>
            <TouchableOpacity onPress={adicionarNovaMesa} style={{alignItems:'center'}}><Text style={{fontSize: 22}}>➕🪑</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setTela('admin')} style={{alignItems:'center'}}><Text style={{fontSize: 22}}>➕🍔</Text></TouchableOpacity>
            <TouchableOpacity onPress={()=>setTela('extrato')} style={{alignItems:'center'}}><Text style={{fontSize: 22}}>💰</Text></TouchableOpacity>
          </View>
        </View>
        {mesas.length === 0 ? (
          <View style={{alignItems:'center', marginTop:50}}>
            <Text>Sem mesas.</Text>
            <TouchableOpacity style={[styles.buttonMain, {marginTop:20}]} onPress={adicionarNovaMesa}><Text style={styles.btnText}>CRIAR PRIMEIRA MESA</Text></TouchableOpacity>
          </View>
        ) : (
          <FlatList
            key="grid_mesas" 
            data={mesas}
            keyExtractor={item => item.key}
            numColumns={3}
            renderItem={({ item }) => (
              <TouchableOpacity style={[styles.cardMesa, item.status === 'ocupada' ? styles.mesaOcupada : styles.mesaLivre]} onPress={() => selecionarMesa(item)}>
                <Text style={[styles.txtMesa, item.status==='ocupada' && {color:'#FFF'}]}>{item.numero}</Text>
                {item.status === 'ocupada' && (
                  <Text numberOfLines={1} style={{color:'#FFF', fontWeight:'bold', fontSize:10, marginBottom: 2}}>{item.cliente}</Text>
                )}
                <Text style={[styles.txtStatus, item.status==='ocupada' && {color:'#FFF'}]}>
                  {item.status === 'ocupada' ? `R$ ${(item.total || 0).toFixed(2)}` : 'Livre'}
                </Text>
              </TouchableOpacity>
            )}
          />
        )}
      </SafeAreaView>
    );
  }

  // --- TELA: EXTRATO ---
  if (tela === 'extrato') {
    return (
       <SafeAreaView style={styles.container}>
         <View style={styles.header}><Text style={styles.headerTitle}>Extrato</Text><TouchableOpacity onPress={()=>setTela('mesas')}><Text style={styles.linkBold}>Voltar</Text></TouchableOpacity></View>
         <FlatList key="lista_extrato" data={vendas} keyExtractor={i=>i.key} renderItem={({item}) => {
                const total = Number(item.valor) || 0;
                const gorjeta = Number(item.gorjeta) || 0;
                return (
                  <View style={styles.itemLista}>
                    <View>
                      <Text style={{fontWeight:'bold'}}>Mesa {item.mesa} - {item.cliente}</Text>
                      <Text style={{fontSize:10, color:'#999'}}>Vendedor: {item.vendedor}</Text>
                      {gorjeta > 0 && <Text style={{fontSize:10, color:'#2ecc71'}}>Comissão: R$ {gorjeta.toFixed(2)}</Text>}
                    </View>
                    <Text style={{color:'green', fontWeight:'bold'}}>+ R$ {total.toFixed(2)}</Text>
                  </View>
                );
            }} ListEmptyComponent={<Text style={{textAlign:'center', marginTop:20}}>Nenhuma venda registrada.</Text>}/>
       </SafeAreaView>
    );
  }

  // --- TELA: DETALHE MESA (COM PREÇO UNITÁRIO) ---
  if (tela === 'detalheMesa') {
    if (!mesaEmFoco) { setTela('mesas'); return null; }
    const subtotal = mesaEmFoco.total || 0;
    const valor10 = incluirDezPorcento ? (subtotal * 0.10) : 0;
    const totalFinal = subtotal + valor10;

    const itensParaExibir = agruparItens(mesaEmFoco.itens);

    if (mesaEmFoco.status === 'livre') {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.header}><Text style={styles.headerTitle}>Mesa {mesaEmFoco.numero}</Text><TouchableOpacity onPress={()=>setTela('mesas')}><Text style={styles.linkBold}>Cancelar</Text></TouchableOpacity></View>
          <View style={{marginTop: 50, padding: 20, backgroundColor: '#FFF', borderRadius: 10}}>
            <Text style={{fontSize: 18, textAlign: 'center', marginBottom: 20}}>Quem é o cliente?</Text>
            <TextInput style={styles.input} placeholder="Nome (Ex: Carlos)" value={nomeClienteMesa} onChangeText={setNomeClienteMesa}/>
            <TouchableOpacity style={styles.buttonMain} onPress={abrirMesaComNome}><Text style={styles.btnText}>ABRIR MESA</Text></TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}><Text style={styles.headerTitle}>Mesa {mesaEmFoco.numero}</Text><TouchableOpacity onPress={()=>setTela('mesas')}><Text style={styles.linkBold}>Voltar</Text></TouchableOpacity></View>
        
        <View style={styles.painelTotal}>
          <Text style={{color:'#CCC', fontSize: 12}}>Cliente: {mesaEmFoco.cliente}</Text>
          <Text style={{color:'#FFF', fontSize:32, fontWeight:'bold'}}>R$ {totalFinal.toFixed(2)}</Text>
          <TouchableOpacity style={{marginTop: 10, flexDirection: 'row', alignItems: 'center'}} onPress={() => setIncluirDezPorcento(!incluirDezPorcento)}>
             <Text style={{color: '#FFF', marginRight: 10}}>{incluirDezPorcento ? '✅ Com 10%' : '⬜ Sem 10%'}</Text>
             {incluirDezPorcento && <Text style={{color:'#FFF', fontSize:12}}>+ R$ {valor10.toFixed(2)}</Text>}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.btnAddItem} onPress={()=>setTela('cardapio')}><Text style={styles.btnText}>+ ADICIONAR PEDIDO</Text></TouchableOpacity>
        
        <Text style={{marginBottom: 5, color: '#666', fontSize: 12, textAlign: 'center'}}>Segure no item para tirar 1 unidade 🗑️</Text>
        
        <FlatList 
          data={itensParaExibir}
          keyExtractor={(item, i) => i.toString()} 
          contentContainerStyle={{paddingBottom: 20}}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.itemCard} onLongPress={() => removerItemDaMesa(item.nome)}>
              <View style={styles.itemIcone}>
                 <Text style={{fontSize: 20}}>{getIcone(item.nome)}</Text>
              </View>

              <View style={{flex: 1, marginLeft: 10}}>
                <View style={{flexDirection:'row', alignItems:'center'}}>
                    <View style={styles.badgeQtd}>
                        <Text style={{color:'#FFF', fontWeight:'bold', fontSize:12}}>{item.qtd}x</Text>
                    </View>
                    <Text style={styles.itemNome}>{item.nome}</Text>
                </View>

                {/* --- AQUI ESTÁ O DETALHE QUE VOCÊ PEDIU --- */}
                <View style={{flexDirection:'row', justifyContent:'space-between', marginTop: 2}}>
                    <Text style={{fontSize:11, color:'#999'}}>
                         {item.qtd} un. x R$ {item.precoUnitario.toFixed(2)}
                    </Text>
                    <Text style={styles.itemPreco}>R$ {item.total.toFixed(2)}</Text>
                </View>
                
              </View>

              <Text style={{fontSize: 12, color: '#DDD', marginLeft: 10}}>🗑️</Text>
            </TouchableOpacity>
          )}
        />
        
        <TouchableOpacity style={styles.btnFecharConta} onPress={fecharContaMesa}><Text style={styles.btnText}>FECHAR CONTA ($)</Text></TouchableOpacity>
      </SafeAreaView>
    );
  }

  // --- TELA: CARDÁPIO ---
  if (tela === 'cardapio') {
    return (
      <SafeAreaView style={styles.container}>
        {renderModalQuantidade()} 
        <View style={styles.header}><Text style={styles.headerTitle}>Cardápio</Text><TouchableOpacity onPress={()=>setTela('detalheMesa')}><Text style={styles.linkBold}>Voltar</Text></TouchableOpacity></View>
        <View style={{height:50}}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <TouchableOpacity style={[styles.tab, categoriaFiltro==='todos' && styles.tabAtiva]} onPress={()=>setCategoriaFiltro('todos')}><Text>TUDO</Text></TouchableOpacity>
            {CATEGORIAS.map(c=>(<TouchableOpacity key={c.id} style={[styles.tab, categoriaFiltro===c.id && styles.tabAtiva]} onPress={()=>setCategoriaFiltro(c.id)}><Text>{c.label}</Text></TouchableOpacity>))}
          </ScrollView>
        </View>
        <FlatList data={produtosFiltrados} keyExtractor={i => i.key} renderItem={({item}) => (
            <TouchableOpacity style={styles.cardProduto} onPress={() => abrirModalQuantidade(item)}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                    <Text style={{fontSize: 20, marginRight: 10}}>{getIcone(item.nome)}</Text>
                    <Text style={{fontWeight:'bold'}}>{item.nome}</Text>
                </View>
                <Text style={{color:'green', fontWeight:'bold'}}>R$ {item.preco.toFixed(2)}</Text>
            </TouchableOpacity>
          )}/>
      </SafeAreaView>
    );
  }

  // ADMIN
  if (tela === 'admin') {
     return (
      <SafeAreaView style={styles.container}>
         <View style={styles.header}><Text style={styles.headerTitle}>Novo Produto</Text><TouchableOpacity onPress={()=>setTela('mesas')}><Text style={styles.linkBold}>Voltar</Text></TouchableOpacity></View>
         <View style={{marginTop:20}}>
          <Text>Nome:</Text><TextInput style={styles.input} value={novoNome} onChangeText={setNovoNome} placeholder="Ex: Coca-Cola"/>
          <Text>Preço:</Text><TextInput style={styles.input} value={novoPreco} onChangeText={setNovoPreco} keyboardType="numeric" placeholder="Ex: 5.00"/>
          <Text style={{marginBottom:10}}>Categoria:</Text>
          <View style={{flexDirection:'row', flexWrap:'wrap', marginBottom:20}}>
            {CATEGORIAS.map(c => (
              <TouchableOpacity key={c.id} style={[styles.tab, categoriaCadastro===c.id && styles.tabAtiva, {marginBottom:5}]} onPress={()=>setCategoriaCadastro(c.id)}><Text>{c.label}</Text></TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.buttonMain} onPress={cadastrarProduto}><Text style={styles.btnText}>SALVAR PRODUTO</Text></TouchableOpacity>
         </View>
      </SafeAreaView>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', padding: 15 },
  loginContainer: { flex: 1, justifyContent: 'center', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  headerTitle: { fontSize: 20, fontWeight: 'bold' },
  linkBold: { color: '#007AFF', fontWeight: 'bold' },
  link: { color: '#007AFF', textAlign:'center', marginTop:15 },
  logoText: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 30, color: '#007AFF' },
  input: { backgroundColor: '#FFF', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#ddd', marginBottom: 15 },
  buttonMain: { backgroundColor: '#007AFF', padding: 15, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#FFF', fontWeight: 'bold' },
  cardMesa: { flex: 1, margin: 5, aspectRatio: 1, justifyContent: 'center', alignItems: 'center', borderRadius: 10, elevation: 2 },
  mesaLivre: { backgroundColor: '#FFF', borderWidth: 2, borderColor: '#2ecc71' },
  mesaOcupada: { backgroundColor: '#e74c3c' },
  txtMesa: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  txtStatus: { fontSize: 12, color: '#666' },
  painelTotal: { backgroundColor: '#333', padding: 20, borderRadius: 10, alignItems: 'center', marginBottom: 10 },
  btnAddItem: { backgroundColor: '#f39c12', padding: 15, borderRadius: 8, alignItems: 'center', marginBottom: 20 },
  btnFecharConta: { backgroundColor: '#27ae60', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 20 },
  itemCard: {
    backgroundColor: '#FFF',
    padding: 10,
    marginBottom: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  itemIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center'
  },
  badgeQtd: {
    backgroundColor: '#333',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 6
  },
  itemNome: { fontSize: 16, fontWeight: '600', color: '#333' },
  itemPreco: { fontSize: 14, color: '#2ecc71', fontWeight: 'bold' },
  itemLista: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, backgroundColor: '#FFF', marginBottom: 5, borderRadius: 5 },
  cardProduto: { backgroundColor: '#FFF', padding: 15, marginBottom: 10, borderRadius: 8, flexDirection: 'row', justifyContent: 'space-between' },
  tab: { marginRight: 10, padding: 8, backgroundColor: '#ddd', borderRadius: 15, height: 35 },
  tabAtiva: { backgroundColor: '#007AFF' },
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalView: { width: '85%', backgroundColor: 'white', borderRadius: 20, padding: 25, alignItems: 'center', shadowColor: '#000', elevation: 5 },
  modalTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 5 },
  btnQtd: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#EEE', alignItems: 'center', justifyContent: 'center' },
  txtBtnQtd: { fontSize: 30, color: '#333', fontWeight: 'bold' },
  btnAtalho: { paddingVertical: 8, paddingHorizontal: 15, backgroundColor: '#E0F7FA', borderRadius: 20, borderWidth: 1, borderColor: '#00BCD4' }
});